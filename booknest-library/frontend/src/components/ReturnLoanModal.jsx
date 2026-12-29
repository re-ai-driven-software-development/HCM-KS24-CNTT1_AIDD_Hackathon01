import { formatDate } from "../utils/loanHelpers";

export default function ReturnLoanModal({
  loan,
  returnCondition,
  onChangeCondition,
  onSubmit,
  onClose,
}) {
  if (!loan) return null;

  return (
    <div
      className="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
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
            <h3 id="return-modal-title">Trả sách — Phiếu #{loan.id}</h3>
          </div>
          <button
            type="button"
            className="modal-close"
            aria-label="Đóng"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="modal-info">
          <div><strong>Sách:</strong> {loan.book?.title}</div>
          <div><strong>Thành viên:</strong> {loan.member?.fullName}</div>
          <div><strong>Hạn trả:</strong> {formatDate(loan.dueDate)}</div>
        </div>
        <form noValidate onSubmit={onSubmit}>
          <label className="modal-field">
            Tình trạng sách khi trả
            <select
              value={returnCondition}
              onChange={(e) => onChangeCondition(e.target.value)}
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
              onClick={onClose}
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
  );
}
