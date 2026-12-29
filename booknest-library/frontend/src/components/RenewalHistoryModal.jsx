import { formatDate, money } from "../utils/loanHelpers";

export default function RenewalHistoryModal({ historyPanel, onClose }) {
  if (!historyPanel) return null;

  return (
    <div
      className="modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-modal-title"
      >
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
            onClick={onClose}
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
                  <th scope="col" className="nowrap">Lần</th>
                  <th scope="col" className="nowrap">Ngày thực hiện</th>
                  <th scope="col" className="nowrap">Hạn trả cũ</th>
                  <th scope="col" className="nowrap">Hạn trả mới</th>
                  <th scope="col" className="nowrap">Số ngày thêm</th>
                  <th scope="col" className="nowrap">Phạt</th>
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
  );
}
