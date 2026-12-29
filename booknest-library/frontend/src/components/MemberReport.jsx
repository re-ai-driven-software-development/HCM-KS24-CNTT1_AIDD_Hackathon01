import { formatDate, money } from "../utils/loanHelpers";

export default function MemberReport({
  reportRange,
  reportDateError,
  reportData,
  onChangeDate,
  onSubmit,
}) {
  return (
    <div className="card">
      <h3>Báo cáo theo thành viên</h3>
      <form noValidate className="report-controls" onSubmit={onSubmit}>
        <label className="form-date-label">
          Từ ngày
          <input
            type="date"
            className={reportDateError ? "input-invalid" : ""}
            aria-invalid={Boolean(reportDateError)}
            aria-describedby={reportDateError ? "report-date-error" : undefined}
            value={reportRange.from}
            onChange={(e) => onChangeDate("from", e.target.value)}
          />
        </label>
        <label className="form-date-label">
          Đến ngày
          <input
            type="date"
            className={reportDateError ? "input-invalid" : ""}
            aria-invalid={Boolean(reportDateError)}
            aria-describedby={reportDateError ? "report-date-error" : undefined}
            value={reportRange.to}
            onChange={(e) => onChangeDate("to", e.target.value)}
          />
        </label>
        <button type="submit" className="btn-modal btn-pickup">
          Xem báo cáo
        </button>
      </form>
      {reportDateError && (
        <p id="report-date-error" className="field-error" role="alert">
          {reportDateError}
        </p>
      )}
      <p className="muted report-note">
        Chỉ tính phiếu Đã trả trong khoảng ngày (tính cả 2 đầu). Tổng phạt = phạt gia hạn + phạt trễ
        (không cộng phí hỏng nhẹ). Sắp xếp theo mã thành viên tăng dần, không xếp hạng.
      </p>
      {reportData && (
        reportData.members.length === 0 ? (
          <p className="muted">
            Không có phiếu trả nào trong khoảng {formatDate(reportData.from)} –{" "}
            {formatDate(reportData.to)}.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col" className="nowrap">Mã TV</th>
                  <th scope="col">Tên thành viên</th>
                  <th scope="col" className="nowrap">Số phiếu trả</th>
                  <th scope="col" className="nowrap">Số phiếu trễ</th>
                  <th scope="col" className="nowrap">Tổng phạt</th>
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
  );
}
