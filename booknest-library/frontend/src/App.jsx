import { useEffect, useRef, useState } from "react";
import { createLoan, fetchBooks, fetchHealth, fetchLoans, fetchMembers, pickupLoan } from "./api/loansApi";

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
  const keywordDebounceRef = useRef(null);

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
            <input type="date" value={form.borrowDate} onChange={(e) => setForm({ ...form, borrowDate: e.target.value })} />
          </label>
          <button type="submit">Tạo phiếu</button>
        </form>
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
        <table>
          <thead>
            <tr>
              <th className="nowrap">ID</th>
              <th>Sách</th>
              <th>Thành viên</th>
              <th className="nowrap">Ngày mượn</th>
              <th className="nowrap">Hạn trả</th>
              <th className="nowrap">Phạt</th>
              <th className="nowrap">Trạng thái</th>
              <th className="nowrap">Thao tác</th>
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
                <td className="nowrap">{money(loan.renewalFine + loan.lateFine)}</td>
                <td className="nowrap">{STATUS_LABELS[loan.status] || loan.status}</td>
                <td className="nowrap">
                  {loan.status === "RESERVED" && (
                    <button type="button" className="btn-sm" onClick={() => handlePickup(loan.id)}>
                      Nhận sách
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
