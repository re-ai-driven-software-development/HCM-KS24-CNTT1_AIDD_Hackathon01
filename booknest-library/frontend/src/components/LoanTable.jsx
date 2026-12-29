import { STATUS_LABELS, formatDate, money } from "../utils/loanHelpers";

export default function LoanTable({
  loans,
  members,
  filters,
  onChangeFilter,
  onPickup,
  onOpenRenew,
  onOpenReturn,
  onShowHistory,
}) {
  return (
    <div className="card">
      <div className="filter-row">
        <select
          aria-label="Lọc theo trạng thái"
          value={filters.status}
          onChange={(e) => onChangeFilter("status", e.target.value)}
        >
          <option value="">Tất cả trạng thái</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Lọc theo thành viên"
          value={filters.memberId}
          onChange={(e) => onChangeFilter("memberId", e.target.value)}
        >
          <option value="">Tất cả thành viên</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.fullName}
            </option>
          ))}
        </select>
        <input
          type="search"
          aria-label="Tìm theo tên sách"
          placeholder="Tìm theo tên sách"
          value={filters.keyword}
          onChange={(e) => onChangeFilter("keyword", e.target.value)}
        />
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col" className="nowrap">ID</th>
              <th scope="col">Sách</th>
              <th scope="col">Thành viên</th>
              <th scope="col" className="nowrap">Ngày mượn</th>
              <th scope="col" className="nowrap">Hạn trả</th>
              <th scope="col" className="nowrap">Gia hạn</th>
              <th scope="col" className="nowrap">Phạt</th>
              <th scope="col" className="nowrap">Trạng thái</th>
              <th scope="col" className="nowrap text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {loans.length === 0 ? (
              <tr>
                <td colSpan={9} className="empty-cell">
                  Không có phiếu mượn nào phù hợp bộ lọc hiện tại.
                </td>
              </tr>
            ) : (
              loans.map((loan) => (
                <tr key={loan.id}>
                  <td className="nowrap">{loan.id}</td>
                  <td>{loan.book?.title}</td>
                  <td>{loan.member?.fullName}</td>
                  <td className="nowrap">{formatDate(loan.borrowDate)}</td>
                  <td className="nowrap">{formatDate(loan.dueDate)}</td>
                  <td className="nowrap">
                    {loan.renewalCount}/2 lần · {loan.renewedDays} ngày
                  </td>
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
                          onClick={() => onPickup(loan.id)}
                        >
                          Nhận sách
                        </button>
                      )}
                      {loan.status === "BORROWED" && (
                        <>
                          <button
                            type="button"
                            className="btn-action btn-renew"
                            onClick={() => onOpenRenew(loan)}
                          >
                            Gia hạn
                          </button>
                          <button
                            type="button"
                            className="btn-action btn-return"
                            onClick={() => onOpenReturn(loan)}
                          >
                            Trả sách
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn-action btn-history"
                        onClick={() => onShowHistory(loan)}
                      >
                        Lịch sử
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
