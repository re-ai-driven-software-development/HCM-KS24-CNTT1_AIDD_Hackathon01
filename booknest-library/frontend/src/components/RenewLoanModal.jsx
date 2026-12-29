import { formatDate } from "../utils/loanHelpers";

export default function RenewLoanModal({
  loan,
  renewDays,
  onChangeDays,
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
        className="modal modal-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="renew-modal-title"
      >
        <div className="modal-header">
          <div>
            <h3 id="renew-modal-title">Gia hạn phiếu #{loan.id}</h3>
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
          <div><strong>Hạn trả hiện tại:</strong> {formatDate(loan.dueDate)}</div>
          <div>
            <strong>Đã gia hạn:</strong> {loan.renewalCount}/2 lần · {loan.renewedDays} ngày
          </div>
        </div>
        <form noValidate onSubmit={onSubmit}>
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
              onChange={(e) => onChangeDays(e.target.value)}
            />
          </label>
          <div className="modal-actions">
            <button
              type="button"
              className="btn-modal btn-history"
              onClick={onClose}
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
  );
}
