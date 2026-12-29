import { useEffect, useRef, useState } from "react";
import {
  createLoan,
  fetchBooks,
  fetchHealth,
  fetchLoanRenewals,
  fetchLoans,
  fetchMemberReport,
  fetchMembers,
  pickupLoan,
  renewLoan,
  returnLoan,
} from "./api/loansApi";

const INITIAL_FORM = {
  memberId: "1",
  bookId: "1",
  borrowDate: "2026-12-24",
};

const STATUS_LABELS = {
  RESERVED: "Đã đặt",
  BORROWED: "Đang mượn",
  RETURNED: "Đã trả",
  CANCELLED: "Đã huỷ",
};

const ERROR_MESSAGES = {
  "Invalid status filter": "Trạng thái lọc không hợp lệ.",
  "memberId must be a positive integer": "Mã thành viên phải là số nguyên dương.",
  "Member not found": "Không tìm thấy thành viên.",
  "Book not found": "Không tìm thấy sách.",
  "Loan not found": "Không tìm thấy phiếu mượn.",
  "memberId is required": "Vui lòng chọn thành viên.",
  "bookId is required": "Vui lòng chọn sách.",
  "borrowDate cannot be in the past": "Ngày hẹn lấy không được ở trong quá khứ.",
  "A member holds at most 3 loans (RESERVED or BORROWED)":
    "Mỗi thành viên chỉ được giữ tối đa 3 phiếu (Đã đặt hoặc Đang mượn).",
  "Only RESERVED loans can be picked up": "Chỉ nhận được sách đối với phiếu đang ở trạng thái Đã đặt.",
  "Pickup is only allowed within 3 days from borrowDate":
    "Chỉ được nhận sách trong vòng 3 ngày kể từ ngày hẹn lấy (từ ngày hẹn đến hết ngày thứ 3).",
  "extraDays must be an integer between 1 and 7":
    "Số ngày gia hạn phải là số nguyên từ 1 đến 7.",
  "Only BORROWED loans can be renewed":
    "Chỉ gia hạn được phiếu đang ở trạng thái Đang mượn.",
  "Loans overdue by more than 5 days cannot be renewed":
    "Phiếu quá hạn trên 5 ngày không thể gia hạn.",
  "A loan can be renewed at most 2 times":
    "Mỗi phiếu chỉ được gia hạn tối đa 2 lần.",
  "Total renewed days across BORROWED loans cannot exceed 10 days":
    "Tổng số ngày gia hạn của các phiếu đang mượn vượt quá hạn mức 10 ngày.",
  "condition must be GOOD or MINOR_DAMAGE":
    "Tình trạng sách không hợp lệ (chỉ chấp nhận Bình thường hoặc Hỏng nhẹ).",
  "Only BORROWED loans can be returned":
    "Chỉ trả được sách đối với phiếu đang ở trạng thái Đang mượn.",
  "from date must not be after to date":
    "Ngày bắt đầu không được sau ngày kết thúc.",
  "Invalid JSON payload": "Dữ liệu gửi lên không đúng định dạng JSON.",
};

const translateError = (message) => {
  if (!message) return "Đã xảy ra lỗi không xác định.";
  if (ERROR_MESSAGES[message]) return ERROR_MESSAGES[message];
  if (message.startsWith("Invalid parameter:")) {
    return "Tham số yêu cầu không hợp lệ.";
  }
  if (message.includes("must be a valid YYYY-MM-DD date") || message.includes("not a valid calendar date")) {
    return "Ngày không hợp lệ.";
  }
  return message;
};

const formatDate = (isoDate) => {
  if (!isoDate || typeof isoDate !== "string") return isoDate || "";
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
};

const money = (value) => `${Number(value || 0).toLocaleString("vi-VN")} VND`;

export default function App() {
  const [today, setToday] = useState("...");
  const [books, setBooks] = useState([]);
  const [members, setMembers] = useState([]);
  const [loans, setLoans] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [filters, setFilters] = useState({ status: "", keyword: "", memberId: "" });
  const [banner, setBanner] = useState(null);
  const [renewModal, setRenewModal] = useState(null);
  const [renewDays, setRenewDays] = useState("");
  const [returnModal, setReturnModal] = useState(null);
  const [returnCondition, setReturnCondition] = useState("GOOD");
  const [historyPanel, setHistoryPanel] = useState(null);
  const [activeTab, setActiveTab] = useState("loans");
  const [reportRange, setReportRange] = useState({ from: "2026-12-01", to: "2026-12-21" });
  const [reportData, setReportData] = useState(null);
  const keywordDebounceRef = useRef(null);

  const isIsoDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || "");
  const reportDateError = !reportRange.from || !reportRange.to
    ? "Vui lòng chọn đủ Từ ngày và Đến ngày."
    : reportRange.from > reportRange.to
      ? "Từ ngày không được lớn hơn Đến ngày."
      : "";
  const borrowDateError =
    isIsoDate(today) && form.borrowDate && form.borrowDate < today
      ? "Ngày hẹn lấy không được nhỏ hơn ngày hệ thống."
      : "";

  const showBanner = (type, text) => {
    setBanner({ id: Date.now(), type, text });
  };

  useEffect(() => {
    if (!banner) return undefined;
    const timer = setTimeout(() => {
      setBanner(null);
    }, 4500);
    return () => clearTimeout(timer);
  }, [banner?.id]);

  useEffect(() => {
    if (!renewModal && !returnModal && !historyPanel) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        if (returnModal) {
          setReturnModal(null);
        } else if (renewModal) {
          setRenewModal(null);
        } else if (historyPanel) {
          setHistoryPanel(null);
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [renewModal, returnModal, historyPanel]);

  async function refreshList(nextFilters = filters) {
    try {
      const [healthData, loansData, membersData] = await Promise.all([
        fetchHealth(),
        fetchLoans(nextFilters),
        fetchMembers(),
      ]);
      setToday(healthData.today);
      setLoans(loansData.loans);
      setMembers(membersData.members);
    } catch (err) {
      showBanner("err", translateError(err.message));
    }
  }

  useEffect(() => {
    refreshList();
    fetchBooks()
      .then((data) => setBooks(data.books))
      .catch((err) => showBanner("err", translateError(err.message)));
    return () => {
      if (keywordDebounceRef.current) {
        clearTimeout(keywordDebounceRef.current);
      }
    };
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    try {
      const data = await createLoan({ ...form, memberId: Number(form.memberId), bookId: Number(form.bookId) });
      showBanner("ok", `Đã tạo phiếu mượn #${data.loan.id}, hạn trả ${formatDate(data.loan.dueDate)}`);
      setForm(INITIAL_FORM);
      await refreshList();
    } catch (err) {
      showBanner("err", translateError(err.message));
    }
  }

  async function handlePickup(loanId) {
    try {
      const data = await pickupLoan(loanId);
      showBanner("ok", `Đã nhận sách cho phiếu mượn #${data.loan.id}`);
      await refreshList();
    } catch (err) {
      showBanner("err", translateError(err.message));
    }
  }

  function openRenewModal(loan) {
    setRenewModal(loan);
    setRenewDays("");
  }

  async function handleSubmitRenew(event) {
    event.preventDefault();
    if (!renewModal) return;
    const rawValue = renewDays.trim();
    if (!/^\d+$/.test(rawValue)) {
      showBanner("err", "Số ngày gia hạn phải là số nguyên từ 1 đến 7.");
      return;
    }
    const extraDays = Number(rawValue);
    if (!Number.isInteger(extraDays) || extraDays < 1 || extraDays > 7) {
      showBanner("err", "Số ngày gia hạn phải là số nguyên từ 1 đến 7.");
      return;
    }
    try {
      const data = await renewLoan(renewModal.id, extraDays);
      const fineText = data.fine > 0 ? `, phạt trễ ${money(data.fine)}` : ", không phát sinh phạt";
      showBanner(
        "ok",
        `Đã gia hạn phiếu #${data.loan.id} thêm ${extraDays} ngày, hạn mới ${formatDate(data.loan.dueDate)}${fineText}`
      );
      setRenewModal(null);
      setRenewDays("");
      await refreshList();
    } catch (err) {
      showBanner("err", translateError(err.message));
    }
  }

  function openReturnModal(loan) {
    setReturnModal(loan);
    setReturnCondition("GOOD");
  }

  async function handleSubmitReturn(event) {
    event.preventDefault();
    if (!returnModal) return;
    try {
      const data = await returnLoan(returnModal.id, returnCondition);
      const loan = data.loan;
      const parts = [`Đã trả phiếu #${loan.id}`];
      if (loan.lateFine > 0) parts.push(`phạt trễ ${money(loan.lateFine)}`);
      if (loan.damageFee > 0) parts.push(`phí hỏng nhẹ ${money(loan.damageFee)}`);
      const sign = loan.pointsChange > 0 ? `+${loan.pointsChange}` : `${loan.pointsChange}`;
      parts.push(`điểm thay đổi ${sign}`);
      showBanner("ok", parts.join(" · "));
      setReturnModal(null);
      await refreshList();
      if (reportData) {
        try {
          const nextReport = await fetchMemberReport(reportRange.from, reportRange.to);
          setReportData(nextReport);
        } catch {
          // Keep existing report state if current filter inputs are invalid
        }
      }
    } catch (err) {
      showBanner("err", translateError(err.message));
    }
  }

  async function loadReport(range = reportRange) {
    try {
      const data = await fetchMemberReport(range.from, range.to);
      setReportData(data);
    } catch (err) {
      setReportData(null);
      showBanner("err", translateError(err.message));
    }
  }

  async function handleLoadReport(event) {
    event.preventDefault();
    await loadReport(reportRange);
  }

  function changeReportDate(field, value) {
    const next = { ...reportRange, [field]: value };
    setReportRange(next);
    if (!next.from || !next.to || next.from > next.to) {
      setReportData(null);
    }
  }

  function switchTab(tab) {
    setActiveTab(tab);
    if (tab === "reports" && !reportData && !reportDateError) {
      loadReport(reportRange);
    }
  }

  async function handleShowHistory(loan) {
    try {
      const data = await fetchLoanRenewals(loan.id);
      setHistoryPanel({
        loanId: loan.id,
        bookTitle: loan.book?.title || "",
        memberName: loan.member?.fullName || "",
        history: data.history || [],
      });
    } catch (err) {
      showBanner("err", translateError(err.message));
    }
  }

  function changeFilter(field, value) {
    const next = { ...filters, [field]: value };
    setFilters(next);
    if (keywordDebounceRef.current) {
      clearTimeout(keywordDebounceRef.current);
      keywordDebounceRef.current = null;
    }
    if (field === "keyword") {
      keywordDebounceRef.current = setTimeout(() => {
        refreshList(next);
      }, 250);
    } else {
      refreshList(next);
    }
  }

  return (
    <div>
      <h1>BookNest</h1>
      <div className="meta">Quản lý mượn sách thư viện · Ngày hệ thống: {formatDate(today)}</div>

      <div className="tabs" role="tablist" aria-label="Điều hướng chức năng">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "loans"}
          className={`tab-btn${activeTab === "loans" ? " active" : ""}`}
          onClick={() => switchTab("loans")}
        >
          Quản lý phiếu mượn
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "reports"}
          className={`tab-btn${activeTab === "reports" ? " active" : ""}`}
          onClick={() => switchTab("reports")}
        >
          Báo cáo theo thành viên
        </button>
      </div>

      {banner && (
        <div key={banner.id} className={`banner ${banner.type}`} role="status">
          <span>{banner.text}</span>
          <button
            type="button"
            className="banner-close"
            aria-label="Đóng thông báo"
            onClick={() => setBanner(null)}
          >
            ×
          </button>
        </div>
      )}

      {activeTab === "loans" && (
        <>
          <div className="card">
            <h3>Tạo phiếu mượn (đặt giữ sách)</h3>
            <form className="form-grid" onSubmit={handleCreate}>
              <select value={form.memberId} onChange={(e) => setForm({ ...form, memberId: e.target.value })}>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName} ({member.points} điểm)
                  </option>
                ))}
              </select>
              <select value={form.bookId} onChange={(e) => setForm({ ...form, bookId: e.target.value })}>
                {books.map((book) => (
                  <option key={book.id} value={book.id}>
                    {book.title}
                  </option>
                ))}
              </select>
              <label className="form-date-label">
                Ngày hẹn lấy
                <input
                  type="date"
                  className={borrowDateError ? "input-invalid" : ""}
                  aria-invalid={Boolean(borrowDateError)}
                  value={form.borrowDate}
                  onChange={(e) => setForm({ ...form, borrowDate: e.target.value })}
                />
              </label>
              <button type="submit" className="btn-modal btn-create">
                Tạo phiếu
              </button>
            </form>
            {borrowDateError && <p className="field-error">{borrowDateError}</p>}
          </div>

          <div className="card">
        <div className="filter-row">
          <select value={filters.status} onChange={(e) => changeFilter("status", e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select value={filters.memberId} onChange={(e) => changeFilter("memberId", e.target.value)}>
            <option value="">Tất cả thành viên</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.fullName}
              </option>
            ))}
          </select>
          <input
            placeholder="Tìm theo tên sách"
            value={filters.keyword}
            onChange={(e) => changeFilter("keyword", e.target.value)}
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="nowrap">ID</th>
                <th>Sách</th>
                <th>Thành viên</th>
                <th className="nowrap">Ngày mượn</th>
                <th className="nowrap">Hạn trả</th>
                <th className="nowrap">Gia hạn</th>
                <th className="nowrap">Phạt</th>
                <th className="nowrap">Trạng thái</th>
                <th className="nowrap text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loans.map((loan) => (
                <tr key={loan.id}>
                  <td className="nowrap">{loan.id}</td>
                  <td>{loan.book?.title}</td>
                  <td>{loan.member?.fullName}</td>
                  <td className="nowrap">{formatDate(loan.borrowDate)}</td>
                  <td className="nowrap">{formatDate(loan.dueDate)}</td>
                  <td className="nowrap">{loan.renewalCount}/2 lần · {loan.renewedDays} ngày</td>
                  <td className="nowrap">
                    {money(loan.renewalFine + loan.lateFine)}
                    {loan.damageFee > 0 && (
                      <div className="sub-note">+{money(loan.damageFee)} hỏng nhẹ</div>
                    )}
                  </td>
                  <td className="nowrap">{STATUS_LABELS[loan.status] || loan.status}</td>
                  <td className="nowrap">
                    <div className="action-group">
                      {loan.status === "RESERVED" && (
                        <button
                          type="button"
                          className="btn-action btn-pickup"
                          onClick={() => handlePickup(loan.id)}
                        >
                          Nhận sách
                        </button>
                      )}
                      {loan.status === "BORROWED" && (
                        <>
                          <button
                            type="button"
                            className="btn-action btn-renew"
                            onClick={() => openRenewModal(loan)}
                          >
                            Gia hạn
                          </button>
                          <button
                            type="button"
                            className="btn-action btn-return"
                            onClick={() => openReturnModal(loan)}
                          >
                            Trả sách
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn-action btn-history"
                        onClick={() => handleShowHistory(loan)}
                      >
                        Lịch sử
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {activeTab === "reports" && (
        <div className="card">
          <h3>Báo cáo theo thành viên</h3>
          <form noValidate className="report-controls" onSubmit={handleLoadReport}>
            <label className="form-date-label">
              Từ ngày
              <input
                type="date"
                className={reportDateError ? "input-invalid" : ""}
                aria-invalid={Boolean(reportDateError)}
                value={reportRange.from}
                onChange={(e) => changeReportDate("from", e.target.value)}
              />
            </label>
            <label className="form-date-label">
              Đến ngày
              <input
                type="date"
                className={reportDateError ? "input-invalid" : ""}
                aria-invalid={Boolean(reportDateError)}
                value={reportRange.to}
                onChange={(e) => changeReportDate("to", e.target.value)}
              />
            </label>
            <button type="submit" className="btn-modal btn-pickup">
              Xem báo cáo
            </button>
          </form>
          {reportDateError && <p className="field-error">{reportDateError}</p>}
          <p className="muted report-note">
            Chỉ tính phiếu Đã trả trong khoảng ngày (tính cả 2 đầu). Tổng phạt = phạt gia hạn + phạt trễ
            (không cộng phí hỏng nhẹ). Sắp xếp theo mã thành viên tăng dần, không xếp hạng.
          </p>
          {reportData && (
            reportData.members.length === 0 ? (
              <p className="muted">
                Không có phiếu trả nào trong khoảng {formatDate(reportData.from)} – {formatDate(reportData.to)}.
              </p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th className="nowrap">Mã TV</th>
                      <th>Tên thành viên</th>
                      <th className="nowrap">Số phiếu trả</th>
                      <th className="nowrap">Số phiếu trễ</th>
                      <th className="nowrap">Tổng phạt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.members.map((row) => (
                      <tr key={row.memberId}>
                        <td className="nowrap">{row.memberId}</td>
                        <td>{row.memberName}</td>
                        <td className="nowrap">{row.returnedCount}</td>
                        <td className="nowrap">{row.lateCount}</td>
                        <td className="nowrap">{money(row.totalFine)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      )}

      {returnModal && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setReturnModal(null);
          }}
        >
          <div
            className="modal modal-sm modal-return"
            role="dialog"
            aria-modal="true"
            aria-labelledby="return-modal-title"
          >
            <div className="modal-header">
              <div>
                <h3 id="return-modal-title">Trả sách — Phiếu #{returnModal.id}</h3>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Đóng"
                onClick={() => setReturnModal(null)}
              >
                ×
              </button>
            </div>
            <div className="modal-info">
              <div><strong>Sách:</strong> {returnModal.book?.title}</div>
              <div><strong>Thành viên:</strong> {returnModal.member?.fullName}</div>
              <div><strong>Hạn trả:</strong> {formatDate(returnModal.dueDate)}</div>
            </div>
            <form noValidate onSubmit={handleSubmitReturn}>
              <label className="modal-field">
                Tình trạng sách khi trả
                <select
                  value={returnCondition}
                  onChange={(e) => setReturnCondition(e.target.value)}
                >
                  <option value="GOOD">Bình thường</option>
                  <option value="MINOR_DAMAGE">Hỏng nhẹ</option>
                </select>
              </label>
              <p className="muted modal-hint">
                Quy tắc hỏng nhẹ: thu phí 20% giá sách (làm tròn xuống bội số 1.000 VND), không cộng
                +10 điểm dù trả đúng hạn; nếu trễ từ 4 ngày vẫn trừ 10 điểm (sàn 0). Phí hỏng nhẹ
                không cộng vào tổng phạt báo cáo.
              </p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-modal btn-history"
                  onClick={() => setReturnModal(null)}
                >
                  Huỷ
                </button>
                <button type="submit" className="btn-modal btn-return">
                  Xác nhận trả
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {renewModal && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRenewModal(null);
          }}
        >
          <div className="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="renew-modal-title">
            <div className="modal-header">
              <div>
                <h3 id="renew-modal-title">Gia hạn phiếu #{renewModal.id}</h3>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Đóng"
                onClick={() => setRenewModal(null)}
              >
                ×
              </button>
            </div>
            <div className="modal-info">
              <div><strong>Sách:</strong> {renewModal.book?.title}</div>
              <div><strong>Thành viên:</strong> {renewModal.member?.fullName}</div>
              <div><strong>Hạn trả hiện tại:</strong> {formatDate(renewModal.dueDate)}</div>
              <div>
                <strong>Đã gia hạn:</strong> {renewModal.renewalCount}/2 lần · {renewModal.renewedDays} ngày
              </div>
            </div>
            <form noValidate onSubmit={handleSubmitRenew}>
              <label className="modal-field">
                Số ngày gia hạn (1–7)
                <input
                  type="number"
                  min="1"
                  max="7"
                  step="1"
                  autoFocus
                  placeholder="Nhập từ 1 đến 7"
                  value={renewDays}
                  onChange={(e) => setRenewDays(e.target.value)}
                />
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-modal btn-history"
                  onClick={() => setRenewModal(null)}
                >
                  Huỷ
                </button>
                <button type="submit" className="btn-modal btn-renew">
                  Xác nhận gia hạn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyPanel && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryPanel(null);
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="history-modal-title">
            <div className="modal-header">
              <div>
                <h3 id="history-modal-title">Lịch sử gia hạn — Phiếu #{historyPanel.loanId}</h3>
                <div className="muted">
                  {historyPanel.bookTitle} · {historyPanel.memberName}
                </div>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Đóng"
                onClick={() => setHistoryPanel(null)}
              >
                ×
              </button>
            </div>
            {historyPanel.history.length === 0 ? (
              <p className="muted">Chưa có lịch sử gia hạn được ghi nhận cho phiếu này.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th className="nowrap">Lần</th>
                      <th className="nowrap">Ngày thực hiện</th>
                      <th className="nowrap">Hạn trả cũ</th>
                      <th className="nowrap">Hạn trả mới</th>
                      <th className="nowrap">Số ngày thêm</th>
                      <th className="nowrap">Phạt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyPanel.history.map((item, idx) => (
                      <tr key={item.id}>
                        <td className="nowrap">{idx + 1}</td>
                        <td className="nowrap">{formatDate(item.renewedDate)}</td>
                        <td className="nowrap">{formatDate(item.oldDueDate)}</td>
                        <td className="nowrap">{formatDate(item.newDueDate)}</td>
                        <td className="nowrap">+{item.extraDays} ngày</td>
                        <td className="nowrap">{money(item.fine)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
