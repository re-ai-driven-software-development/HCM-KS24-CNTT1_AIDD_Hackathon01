export default function CreateLoanForm({
  form,
  members,
  books,
  borrowDateError,
  onChangeField,
  onSubmit,
}) {
  return (
    <div className="card">
      <h3>Tạo phiếu mượn (đặt giữ sách)</h3>
      <form className="form-grid" onSubmit={onSubmit}>
        <label className="form-date-label">
          Thành viên
          <select
            aria-label="Chọn thành viên"
            value={form.memberId}
            onChange={(e) => onChangeField("memberId", e.target.value)}
          >
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.fullName} ({member.points} điểm)
              </option>
            ))}
          </select>
        </label>
        <label className="form-date-label">
          Sách
          <select
            aria-label="Chọn sách"
            value={form.bookId}
            onChange={(e) => onChangeField("bookId", e.target.value)}
          >
            {books.map((book) => (
              <option key={book.id} value={book.id}>
                {book.title}
              </option>
            ))}
          </select>
        </label>
        <label className="form-date-label">
          Ngày hẹn lấy
          <input
            type="date"
            className={borrowDateError ? "input-invalid" : ""}
            aria-invalid={Boolean(borrowDateError)}
            aria-describedby={borrowDateError ? "borrow-date-error" : undefined}
            value={form.borrowDate}
            onChange={(e) => onChangeField("borrowDate", e.target.value)}
          />
        </label>
        <button type="submit" className="btn-modal btn-create">
          Tạo phiếu
        </button>
      </form>
      {borrowDateError && (
        <p id="borrow-date-error" className="field-error" role="alert">
          {borrowDateError}
        </p>
      )}
    </div>
  );
}
