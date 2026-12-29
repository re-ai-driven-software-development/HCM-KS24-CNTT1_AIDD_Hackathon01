# Kế hoạch triển khai — BookNest Library (Hackathon 01 – Đề 04)

Kế hoạch chia nhỏ theo từng bước độc lập, triển khai tuần tự từ `4.1` → `4.2` → `4.3` → phản biện `sample-agent.diff` (`4.4`) → reset `init.sql` gốc, kiểm thử toàn diện & bàn giao (`4.5`) → refactor kiến trúc Frontend modular & chuẩn hóa tương phản WCAG 2.1 AA.

> Mốc gốc: commit `4d18f71` (starter-kit chưa sửa). Sau khi duyệt và commit Chặng 1 (tài liệu quy ước/đặc tả/kế hoạch), thực hiện ít nhất 3 commit theo tiến độ (`4.1`, `4.2`, `4.3` + commit bằng chứng bàn giao).

---

## Bước 1 — Mục 4.1: Sửa lỗi tìm sách, lọc theo thành viên và nhận sách

- **Mục tiêu:** Sửa lỗi tìm kiếm `keyword` (trim + không phân biệt hoa thường + bỏ qua chuỗi chỉ có khoảng trắng), bổ sung lọc `memberId` kết hợp được với `status` và `keyword`, thêm endpoint và nút **Nhận sách** trong cửa sổ 3 ngày.
- **File dự kiến chạm vào:**
  - `booknest-library/backend/src/main/java/com/booknest/service/LoanService.java`
  - `booknest-library/backend/src/main/java/com/booknest/controller/LoanController.java`
  - `booknest-library/backend/src/main/java/com/booknest/exception/GlobalExceptionHandler.java` (nếu cần bắt lỗi sai kiểu path variable `id` trả JSON `400`)
  - `booknest-library/frontend/src/api/loansApi.js`
  - `booknest-library/frontend/src/App.jsx`
- **Cách kiểm chứng cụ thể:**
  - **cURL (trên dữ liệu `init.sql` gốc, `TODAY = 2026-12-22`):**
    - `GET /api/loans?keyword=harry` → trả về các phiếu sách Harry Potter (`#1`, `#6`, `#10`, `#13`, `#14`, `#20`).
    - `GET /api/loans?keyword=%20%20Clean%20Code` → trả về `#2`, `#9`, `#15`.
    - `GET /api/loans?keyword=%20%20%20` → trả về đủ 20 phiếu.
    - `GET /api/loans?status=BORROWED&memberId=1` → trả về `#5`.
    - `GET /api/loans?memberId=0` / `memberId=abc` / `memberId=1.5` → HTTP `400` + `{"error": ...}`.
    - `GET /api/loans?memberId=999` → HTTP `404` + `{"error": ...}`.
    - `POST /api/loans/2/pickup` (chưa tới ngày `2026-12-24`) → HTTP `409`.
    - `POST /api/loans/3/pickup` (hết hạn giữ `2026-12-18`) → HTTP `409`.
    - `POST /api/loans/5/pickup` (đang `BORROWED`) → HTTP `409`.
    - `POST /api/loans/999/pickup` → HTTP `404`.
    - `POST /api/loans/1/pickup` (biên đầu `2026-12-22`) & `POST /api/loans/4/pickup` (biên cuối `2026-12-20`) → HTTP `200`, `status = BORROWED`, `borrowDate` và `dueDate` giữ nguyên.
  - **UI & build:** lọc kết hợp trên giao diện, bấm **Nhận sách**, tải lại trang kiểm tra trạng thái vẫn là `BORROWED`, chạy `npm run build` không lỗi.
  - **Git:** commit tiến độ bước 1 (ví dụ `feat: fix keyword search, add member filter and pickup (4.1)`).

---

## Bước 2 — Mục 4.2: Gia hạn phiếu mượn có phạt trễ và lưu lịch sử

- **Mục tiêu:** Tạo bảng `renewal_history` tự động qua Hibernate JPA, triển khai endpoint `POST /api/loans/{id}/renew` và `GET /api/loans/{id}/renewals`, dùng hàm tính phạt trễ chung (`calculateLateFine`), bổ sung kiểm tra `extraDays` nghiêm ngặt bằng `JsonNode`, hạn mức 10 ngày (chỉ tính `BORROWED`), tối đa 2 lần gia hạn, giao diện gia hạn và xem lịch sử gia hạn.
- **File dự kiến chạm vào:**
  - `booknest-library/backend/src/main/java/com/booknest/model/RenewalHistory.java` *(tạo mới)*
  - `booknest-library/backend/src/main/java/com/booknest/repository/RenewalHistoryRepository.java` *(tạo mới)*
  - `booknest-library/backend/src/main/java/com/booknest/service/LoanService.java`
  - `booknest-library/backend/src/main/java/com/booknest/controller/LoanController.java`
  - `booknest-library/frontend/src/api/loansApi.js`
  - `booknest-library/frontend/src/App.jsx`
  - `booknest-library/frontend/src/styles.css` *(nếu cần chỉnh nhỏ cho khung gia hạn/lịch sử)*
- **Cách kiểm chứng cụ thể:**
  - **MySQL:** sau khi khởi động Backend trên `init.sql` gốc, kiểm tra `SHOW TABLES;` thấy có bảng `renewal_history` và `DESCRIBE renewal_history;` đủ 7 cột đúng kiểu.
  - **cURL (`TODAY = 2026-12-22`):**
    - `POST /api/loans/5/renew` với `{"extraDays":3}` (chưa quá hạn) → HTTP `200`, `fine = 0`, `dueDate = 2026-12-27`, `renewalCount = 1`, `renewedDays = 3`, `history` có 1 bản ghi.
    - `POST /api/loans/6/renew` với `{"extraDays":7}` (quá hạn 3 ngày) → HTTP `200`, `fine = 15000`, `dueDate = 2026-12-29`, `history` có 1 bản ghi.
    - Quá hạn 4–5 ngày (tạm chạy Backend với biến môi trường `BOOKNEST_TODAY=2026-12-23` — **không sửa `.env`** — rồi kiểm thử lại trên dữ liệu sạch): gia hạn `#6` (hạn `2026-12-19`, quá hạn 4 ngày, `dailyFine = 5000`) → `fine = 25000` (`3×5000 + 1×10000`), sau đó kiểm chứng thêm ngày `2026-12-24` (quá hạn 5 ngày) → `fine = 35000`.
    - `POST /api/loans/7/renew` với `{"extraDays":1}` (quá hạn 7 ngày) → HTTP `409`.
    - `POST /api/loans/9/renew` với `{"extraDays":1}` (đã gia hạn 2 lần) → HTTP `409`.
    - `POST /api/loans/10/renew` với `{"extraDays":4}` (thành viên 3 đã có `#9` 7 ngày) → HTTP `409`; với `{"extraDays":3}` → HTTP `200` (`7 + 3 = 10`).
    - Kiểm tra `extraDays` sai: thiếu trường, `{}`, `null`, `2.5`, `"3"`, `"abc"`, `0`, `8`, `true` → đều trả HTTP `400` + `{"error": ...}`.
    - Phiếu `RESERVED` (`#1`), `RETURNED` (`#13`), `CANCELLED` (`#12`) → HTTP `409`; phiếu `999` → HTTP `404`.
    - `GET /api/loans/6/renewals` → HTTP `200`, trả đúng danh sách lịch sử đã lưu trong MySQL.
  - **UI & build:** thao tác gia hạn và mở xem lịch sử trên giao diện, tải lại trang lịch sử vẫn còn nguyên; chạy `npm run build` không lỗi.
  - **Git:** commit tiến độ bước 2 (ví dụ `feat: add loan renewal with late fine and history (4.2)`).

---

## Bước 3 — Mục 4.3: Trả sách, quy tắc `MINOR_DAMAGE`, điểm thưởng và báo cáo thành viên

- **Mục tiêu:** Triển khai `POST /api/loans/{id}/return` (tái sử dụng `calculateLateFine`, cộng/trừ điểm thưởng có sàn `0`, áp dụng đúng quyết định `MINOR_DAMAGE` trong `docs/spec.md`) và `GET /api/reports/members?from=&to=` (không cộng `damageFee`, sắp xếp `memberId` tăng dần, không xếp hạng); bổ sung UI trả sách và bảng báo cáo.
- **File dự kiến chạm vào:**
  - `booknest-library/backend/src/main/java/com/booknest/dto/MemberReportRow.java` *(tạo mới)*
  - `booknest-library/backend/src/main/java/com/booknest/service/LoanService.java`
  - `booknest-library/backend/src/main/java/com/booknest/controller/LoanController.java`
  - `booknest-library/backend/src/main/java/com/booknest/controller/ReportController.java` *(tạo mới)*
  - `booknest-library/frontend/src/api/loansApi.js`
  - `booknest-library/frontend/src/App.jsx`
  - `booknest-library/frontend/src/styles.css` *(nếu cần chỉnh nhỏ cho khu vực báo cáo)*
- **Cách kiểm chứng cụ thể:**
  - **cURL (trên dữ liệu `init.sql` gốc, `TODAY = 2026-12-22`):**
    - `POST /api/loans/5/return` (bỏ trống body hoặc `{"condition":"GOOD"}`, đúng hạn) → `lateFine = 0`, `damageFee = 0`, `pointsChange = 10`, thành viên 1 lên `50` điểm.
    - `POST /api/loans/6/return` với `{"condition":"GOOD"}` (trễ 3 ngày) → `lateFine = 15000`, `pointsChange = 0`.
    - `POST /api/loans/7/return` với `{"condition":"GOOD"}` (trễ 7 ngày, thành viên 5 có `8` điểm) → `lateFine = 33000`, `pointsChange = -8`, thành viên 5 còn `0` điểm.
    - `POST /api/loans/8/return` với `{"condition":"GOOD"}` (trễ 22 ngày, trần giá sách) → `lateFine = 79000`, `pointsChange = -10`.
    - **Ca kiểm `MINOR_DAMAGE` (reset DB trước khi thử `#5`):** `POST /api/loans/5/return` với `{"condition":"MINOR_DAMAGE"}` → `lateFine = 0`, `damageFee = 17000`, `pointsChange = 0`, thành viên 1 giữ nguyên `40` điểm; sau đó báo cáo `from=2026-12-22&to=2026-12-22` cho thành viên 1 có `totalFine = 0` (không cộng `17000`).
    - Kiểm tra `condition` sai (`"BAD"`, `""`, `"good"`, `123`) → HTTP `400`.
    - Kiểm tra trả phiếu sai trạng thái (`#1`, `#12`, `#13`) → HTTP `409`; phiếu `999` → HTTP `404`.
    - Sau khi `RETURNED` (ví dụ `#5`): gọi `/pickup`, `/renew`, `/return` đều → HTTP `409`.
    - Báo cáo `GET /api/reports/members?from=2026-12-01&to=2026-12-21` → đúng 4 thành viên (`1, 2, 3, 4` tăng dần, không có `5`), thành viên 3 có `returnedCount = 1`, `lateCount = 1`, `totalFine = 56000`.
    - Tham số báo cáo sai (thiếu `from`, thiếu `to`, `2026-13-01`, `2026-02-30`, `2026/12/01`, `from > to`) → đều trả HTTP `400`.
  - **UI & build:** thực hiện trả sách `GOOD` và `MINOR_DAMAGE`, xem điểm thành viên cập nhật ngay và giữ nguyên sau reload; lọc báo cáo theo khoảng ngày và kiểm tra bảng hiển thị đúng; chạy `npm run build` không lỗi.
  - **Git:** commit tiến độ bước 3 (ví dụ `feat: add loan return, minor damage rule and member report (4.3)`).

---

## Bước 4 — Mục 4.4: Phản biện `sample-agent.diff`

- **Mục tiêu:** Đọc kỹ `sample-agent.diff` (**tuyệt đối không sửa tệp này**), xác định đúng **3 lỗi** làm sai quy tắc nghiệp vụ ở mục 3 và mục 4 của đề bài.
- **File dự kiến chạm vào:**
  - `submission.md` *(chỉ cập nhật bảng mục 5, mỗi lỗi đủ 3 cột: đoạn mã lỗi, hậu quả có ví dụ bằng dữ liệu mẫu, cách sửa đúng)*
- **Cách kiểm chứng cụ thể:**
  - Chạy `git diff sample-agent.diff` đảm bảo trống (tệp gốc không bị chỉnh sửa).
  - Đối chiếu từng lỗi trực tiếp với yêu cầu ở mục 3, 4.1, 4.2 của đề bài và tính thử bằng số liệu `init.sql`.

---

## Bước 5 — Reset `init.sql` gốc, kiểm thử toàn diện & bàn giao (mục 4.5)

- **Mục tiêu:** Kiểm tra hệ thống chạy sạch từ đầu trên `init.sql` gốc, ghi bằng chứng chạy thật vào `submission.md`, đảm bảo repo sạch và sẵn sàng nộp.
- **File dự kiến chạm vào:**
  - `submission.md` *(điền mục 1, 2, 3, 4, 6 bằng kết quả chạy thật — không chép lời báo cáo suông)*
- **Cách kiểm chứng cụ thể:**
  1. Dừng Backend → chạy `mysql -u root -p < database/init.sql` → khởi động lại Backend `./gradlew bootRun` → xác nhận `GET /api/health` trả `"today":"2026-12-22"` và bảng `renewal_history` tự được tạo.
  2. Chạy kiểm thử toàn bộ ca thành công + ca lỗi của `4.1`, `4.2`, `4.3` và kiểm tra chức năng sẵn có (`POST /api/loans`, giới hạn 3 phiếu, lọc trạng thái) bằng `curl`.
  3. Kiểm thử luồng end-to-end trên trình duyệt (`http://localhost:5173`), tải lại trang xác nhận dữ liệu bền vững, kiểm tra Console trình duyệt không có lỗi đỏ.
  4. Chạy `npm run build` trong `booknest-library/frontend/` không lỗi.
  5. Chạy `git log --oneline`, `git diff --stat 4d18f71`, `git status` để xác nhận:
     - Commit đầu là `4d18f71` (starter-kit chưa sửa), có `>= 3` commit theo tiến độ.
     - Không có file nào sửa ngoài phạm vi (`sample-agent.diff`, `database/init.sql`, `.env` không nằm trong diff).
     - Không commit `.env`, `backend/build/`, `backend/.gradle/`, `frontend/node_modules/`, `frontend/dist/`.
     - `git status` sạch sau commit bàn giao cuối cùng (ví dụ `docs: record verification evidence and diff review in submission.md`).

---

## Bước 6 — Refactor kiến trúc Frontend modular & chuẩn hóa tương phản WCAG 2.1 AA

- **Mục tiêu:** Tách `App.jsx` thành kiến trúc modular React rõ trách nhiệm theo mục `1.2` của `AGENTS.md` và chuẩn hóa độ tương phản/khả năng truy cập đạt chuẩn WCAG 2.1 Level AA theo mục `7` của `docs/spec.md`. **Tuyệt đối không chạm vào mã nguồn Backend**, không sửa `database/init.sql`, `sample-agent.diff`, `.env`, và giữ nguyên 100% hành vi nghiệp vụ đã kiểm chứng.
- **File dự kiến tạo / sửa:**
  - Tạo mới trong `booknest-library/frontend/src/`:
    - `booknest-library/frontend/src/utils/loanHelpers.js` *(`formatDate`, `money`, `translateError`, `isIsoDate`, các hằng số)*
    - `booknest-library/frontend/src/components/ToastBanner.jsx`
    - `booknest-library/frontend/src/components/CreateLoanForm.jsx`
    - `booknest-library/frontend/src/components/LoanTable.jsx`
    - `booknest-library/frontend/src/components/MemberReport.jsx`
    - `booknest-library/frontend/src/components/RenewLoanModal.jsx`
    - `booknest-library/frontend/src/components/ReturnLoanModal.jsx`
    - `booknest-library/frontend/src/components/RenewalHistoryModal.jsx`
  - Chỉnh sửa trong `booknest-library/frontend/src/` *(giữ nguyên `src/main.jsx` và `src/api/loansApi.js`)*:
    - `booknest-library/frontend/src/App.jsx` *(chỉ giữ state điều phối & gọi API)*
    - `booknest-library/frontend/src/styles.css` *(nâng tương phản chữ/nền `>= 4.5:1`, viền control rõ, `:focus-visible`, `prefers-reduced-motion`)*
  - Cập nhật tài liệu bàn giao sau khi refactor xong:
    - `submission.md` *(cập nhật lại Mục 6 với output chạy thật mới nhất)*
- **Cách kiểm chứng cụ thể:**
  1. **Build Frontend:** chạy `npm run build` trong `booknest-library/frontend/` đảm bảo biên dịch sạch, không lỗi.
  2. **Kiểm tra tương phản WCAG 2.1 AA:** xác nhận mọi cặp màu chữ thường/nền (kể cả trạng thái `:hover`) đạt tỷ lệ tương phản `>= 4.5:1`.
  3. **Kiểm tra điều hướng bàn phím & ngữ nghĩa A11y:** kiểm tra điều hướng bằng phím `Tab` / `Shift+Tab` (hiển thị rõ `:focus-visible` trên mọi button, tab, input, select), thẻ bảng có `<th scope="col">`, các modal có `role="dialog"` + `aria-modal="true"` và đóng được bằng phím `Escape`, Console trình duyệt không có lỗi đỏ.
  4. **Kiểm tra phạm vi & cập nhật bàn giao:** xác nhận `git diff booknest-library/backend/ booknest-library/database/init.sql sample-agent.diff` hoàn toàn trống; cập nhật lại **Mục 6 trong `submission.md`** (`git log --oneline`, `git diff --stat 4d18f71 HEAD`, `git status`, `npm run build` và nhận xét phạm vi sửa).
