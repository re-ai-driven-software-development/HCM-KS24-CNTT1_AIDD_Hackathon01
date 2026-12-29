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
import CreateLoanForm from "./components/CreateLoanForm";
import LoanTable from "./components/LoanTable";
import MemberReport from "./components/MemberReport";
import RenewLoanModal from "./components/RenewLoanModal";
import RenewalHistoryModal from "./components/RenewalHistoryModal";
import ReturnLoanModal from "./components/ReturnLoanModal";
import ToastBanner from "./components/ToastBanner";
import {
  INITIAL_FORM,
  formatDate,
  isIsoDate,
  money,
  translateError,
} from "./utils/loanHelpers";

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

  function handleChangeFormField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleCreate(event) {
    event.preventDefault();
    try {
      const data = await createLoan({
        ...form,
        memberId: Number(form.memberId),
        bookId: Number(form.bookId),
      });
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
          id="tab-loans"
          type="button"
          role="tab"
          aria-selected={activeTab === "loans"}
          aria-controls="panel-loans"
          className={`tab-btn${activeTab === "loans" ? " active" : ""}`}
          onClick={() => switchTab("loans")}
        >
          Quản lý phiếu mượn
        </button>
        <button
          id="tab-reports"
          type="button"
          role="tab"
          aria-selected={activeTab === "reports"}
          aria-controls="panel-reports"
          className={`tab-btn${activeTab === "reports" ? " active" : ""}`}
          onClick={() => switchTab("reports")}
        >
          Báo cáo theo thành viên
        </button>
      </div>

      <ToastBanner banner={banner} onClose={() => setBanner(null)} />

      {activeTab === "loans" && (
        <div id="panel-loans" role="tabpanel" aria-labelledby="tab-loans">
          <CreateLoanForm
            form={form}
            members={members}
            books={books}
            borrowDateError={borrowDateError}
            onChangeField={handleChangeFormField}
            onSubmit={handleCreate}
          />
          <LoanTable
            loans={loans}
            members={members}
            filters={filters}
            onChangeFilter={changeFilter}
            onPickup={handlePickup}
            onOpenRenew={openRenewModal}
            onOpenReturn={openReturnModal}
            onShowHistory={handleShowHistory}
          />
        </div>
      )}

      {activeTab === "reports" && (
        <div id="panel-reports" role="tabpanel" aria-labelledby="tab-reports">
          <MemberReport
            reportRange={reportRange}
            reportDateError={reportDateError}
            reportData={reportData}
            onChangeDate={changeReportDate}
            onSubmit={handleLoadReport}
          />
        </div>
      )}

      <ReturnLoanModal
        loan={returnModal}
        returnCondition={returnCondition}
        onChangeCondition={setReturnCondition}
        onSubmit={handleSubmitReturn}
        onClose={() => setReturnModal(null)}
      />

      <RenewLoanModal
        loan={renewModal}
        renewDays={renewDays}
        onChangeDays={setRenewDays}
        onSubmit={handleSubmitRenew}
        onClose={() => setRenewModal(null)}
      />

      <RenewalHistoryModal
        historyPanel={historyPanel}
        onClose={() => setHistoryPanel(null)}
      />
    </div>
  );
}
