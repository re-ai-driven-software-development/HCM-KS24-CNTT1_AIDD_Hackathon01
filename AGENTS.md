# AGENTS.md — Quy ước dự án BookNest Library (Hackathon 01 – Đề 04)

Tài liệu này quy định các nguyên tắc bắt buộc và kiểm chứng được cho coding agent khi làm việc trong repository `HCM-KS24-CNTT1_AIDD_Hackathon01`.

## 1. Kiến trúc & Tech Stack

### 1.1. Tech Stack & Ngôn ngữ

- **Thư mục mã nguồn:** `booknest-library/`
- **Backend (`booknest-library/backend/`):** Java 17, Spring Boot 3.3.5, Spring Web, Spring Data JPA, MySQL Connector/J, Gradle Wrapper (`./gradlew`). Chạy tại cổng `8080`.
- **Database:** MySQL 8, cơ sở dữ liệu `booknest_db`, nạp mẫu bằng `booknest-library/database/init.sql`.
  - Cấu hình `spring.jpa.hibernate.ddl-auto=update` và `spring.jpa.open-in-view=false`.
- **Frontend (`booknest-library/frontend/`):** React 18.3, Vite 5.4. Chạy tại cổng `5173`, proxy `/api` sang `http://localhost:8080`.
- **Ngôn ngữ:**
  - Tài liệu dự án (`AGENTS.md`, `docs/*.md`, `submission.md`) và nhãn giao diện (UI) dùng **tiếng Việt**.
  - Tên tệp mã nguồn, lớp, component, biến, hàm, đường dẫn API, JSON field, bảng và cột CSDL dùng **tiếng Anh** rõ nghĩa.

### 1.2. Kiến trúc mã nguồn (Backend & Frontend)

- **Backend (phân lớp chuẩn Spring Boot):**
  `controller` → `service` → `repository` → `model` (+ `dto` / `exception`)
  - `controller/`: tầng HTTP REST (`LoanController`, `ReportController`, `BookController`, `MemberController`, `HealthController`) — chỉ tiếp nhận request, gọi service và trả JSON phản hồi.
  - `service/`: tầng nghiệp vụ (`LoanService`) — quản lý toàn bộ quy tắc nghiệp vụ, công thức tính phạt/điểm thưởng, báo cáo và giao dịch `@Transactional`.
  - `repository/`: tầng truy cập dữ liệu Spring Data JPA (`BookRepository`, `MemberRepository`, `LoanRepository`, `RenewalHistoryRepository`).
  - `model/`: thực thể JPA ánh xạ bảng MySQL (`Book`, `Member`, `Loan`, `LoanStatus`, `RenewalHistory`).
  - `dto/` & `exception/`: đối tượng truyền dữ liệu (`CreateLoanRequest`, `MemberReportRow`, `ApiErrorResponse`) và xử lý ngoại lệ tập trung (`ApiException`, `GlobalExceptionHandler`).
- **Frontend (modular React, tách nhỏ rõ trách nhiệm):**
  `src/main.jsx` → `src/App.jsx` → `src/api/loansApi.js`, `src/utils/loanHelpers.js`, `src/components/*`
  - `src/main.jsx`: điểm khởi tạo ứng dụng React và nạp `styles.css`.
  - `src/App.jsx`: chỉ giữ state điều phối (dữ liệu, bộ lọc, tab, trạng thái đóng/mở modal, toast) và luồng gọi API.
  - `src/api/loansApi.js`: HTTP client tập trung gọi REST API Backend.
  - `src/utils/loanHelpers.js`: các hàm tiện ích (`formatDate`, `money`, `translateError`, `isIsoDate`) và hằng số (`INITIAL_FORM`, `STATUS_LABELS`, `ERROR_MESSAGES`).
  - `src/components/`: các thành phần giao diện độc lập gồm `ToastBanner`, `CreateLoanForm`, `LoanTable`, `MemberReport`, `RenewLoanModal`, `ReturnLoanModal`, `RenewalHistoryModal`.

### 1.3. Quy ước UI & Accessibility (WCAG 2.1 AA, kiểm chứng được, chống "AI slop")

- Giữ bố cục tối giản, rõ ràng, tập trung vào nghiệp vụ thủ thư; không thêm badge trang trí, gradient, đổ bóng nặng hay widget/thẻ thống kê thừa ngoài yêu cầu nghiệp vụ.
- Mọi cặp màu chữ thường/nền (kể cả trạng thái `:hover`) phải đạt tỷ lệ tương phản **>= 4.5:1** theo chuẩn WCAG 2.1 tiêu chí 1.4.3 (Level AA); viền control (`input`, `select`, `button`) rõ ràng.
- Hỗ trợ điều hướng bàn phím đầy đủ với đường viền `:focus-visible` rõ nét trên toàn bộ button/tab/control và tôn trọng `prefers-reduced-motion: reduce`.
- Mọi control nhập/chọn có `<label>` hoặc `aria-label` rõ nghĩa, thẻ bảng dữ liệu có `<th scope="col">`, thanh chuyển tab dùng `role="tablist"` / `role="tab"` / `role="tabpanel"`, và mọi modal có `role="dialog"`, `aria-modal="true"` cùng khả năng đóng bằng phím `Escape`.

## 2. Quy ước API & Xử lý lỗi

- Mọi phản hồi lỗi phải trả về JSON đúng định dạng:
  ```json
  { "error": "Mô tả lỗi ngắn gọn" }
  ```
- Sử dụng `ApiException` và `GlobalExceptionHandler` có sẵn. Chỉ dùng đúng 3 mã trạng thái cho lỗi nghiệp vụ:
  - `400 Bad Request`: dữ liệu đầu vào thiếu, sai định dạng, sai kiểu JSON, ngày không tồn tại, `from > to`, `memberId` không phải số nguyên dương, `extraDays` ngoài `1..7` hoặc không phải số nguyên JSON, `condition` không hợp lệ.
  - `404 Not Found`: không tìm thấy tài nguyên (`loanId`, `memberId`, `bookId`).
  - `409 Conflict`: vi phạm trạng thái phiếu hoặc quy tắc nghiệp vụ (vượt giới hạn 3 phiếu đang giữ, nhận sách sai trạng thái hoặc ngoài cửa sổ 3 ngày, gia hạn sai trạng thái / quá hạn >= 6 ngày / quá 2 lần / vượt hạn mức 10 ngày, trả phiếu không phải `BORROWED`, thao tác nhận sách/gia hạn sau khi `RETURNED`).
- **Kiểm tra kiểu JSON nghiêm ngặt:** Không để Jackson tự ép kiểu ngầm (coercion) cho `extraDays` (ví dụ `2.5` thành `2` hoặc `"3"` thành `3`). Đọc qua `JsonNode` (hoặc kiểm tra kiểu nguyên bản tương đương) để từ chối mọi giá trị không phải số nguyên JSON bằng mã `400`.
- **Tham số truy vấn số (`memberId`):** Đọc dạng `String` trong controller và tự phân tích số nguyên dương để đảm bảo mọi giá trị sai đều trả về `400` theo định dạng `{"error": "..."}`.

## 3. Quy ước dữ liệu, ngày hệ thống & tính toán

- **Ngày hiện tại (`TODAY`):** Luôn đọc từ cấu hình Spring `booknest.today` (lấy từ biến môi trường `BOOKNEST_TODAY` trong `booknest-library/.env`, mặc định `2026-12-22`).
  - Không gọi `LocalDate.now()`.
  - Không viết cứng ngày `"2026-12-22"` trong logic nghiệp vụ.
  - Không sửa giá trị `BOOKNEST_TODAY` trong `booknest-library/.env`.
- **Không hardcode dữ liệu mẫu:** Giảng viên sẽ chấm lại trên bộ dữ liệu khác `init.sql`. Tuyệt đối không viết cứng `id`, `title`, `fullName`, ngày tháng, giá sách (`price`), mức phạt ngày (`dailyFine`) hoặc điểm thưởng (`points`) mẫu trong mã nguồn.
- **Tiền tệ:** Luôn là **số nguyên VND** (`int` / dùng `long` khi nhân trung gian để tránh tràn số, sau đó ép kiểu về `int`). Không dùng số thực (`float`/`double`) để tính tiền.
- **Điểm thưởng:** Luôn là **số nguyên không âm** (`>= 0`). Khi bị trừ vượt quá điểm hiện có, kẹp sàn về `0` và lưu `pointsChange` là **mức thay đổi thực tế đã áp dụng** (ví dụ thành viên có `8` điểm, bị trừ `10` → còn `0` điểm, `pointsChange = -8`).

## 4. Cơ sở dữ liệu & Bảo toàn tệp gốc

- **Không sửa `sample-agent.diff`** (chỉ đọc để làm mục 4.4 trong `submission.md`).
- **Không sửa `booknest-library/database/init.sql`.**
- **Bảng mới phải tự tạo:** Bảng lưu lịch sử gia hạn (`renewal_history`) phải được khai báo bằng JPA Entity (`@Entity`, `@Table`) để Hibernate **tự động tạo bảng** khi Backend khởi động trên `init.sql` gốc (nhờ `spring.jpa.hibernate.ddl-auto=update`). Không yêu cầu người chấm chạy script SQL phụ.
- Khi cần nạp lại dữ liệu mẫu: dừng Backend → chạy `init.sql` → khởi động lại Backend.

## 5. Phạm vi & An toàn Git

- **Không sửa lan ngoài phạm vi:** Giữ nguyên các chức năng sẵn có (`GET /api/health`, `GET /api/books`, `GET /api/members`, `GET /api/loans`, `POST /api/loans`) và cấu trúc dự án hiện tại. Không thêm thư viện ngoài khi chưa thật sự cần thiết.
- **Không commit các tệp/thư mục nhạy cảm hoặc sinh tự động:**
  - `.env`
  - `build/`, `.gradle/`
  - `backend/build/`, `backend/.gradle/`
  - `frontend/node_modules/`, `frontend/dist/`
- Giữ commit đầu tiên (`4d18f71`) là starter-kit gốc; các commit sau chia theo tiến độ công việc (ít nhất 3 commit).
- Không ghi dữ liệu giả vào `submission.md`; chỉ ghi kết quả chạy thật.

## 6. Lệnh kiểm chứng chuẩn

Chạy trên macOS (Terminal):

```shell
# 1. Nạp lại CSDL gốc (DỪNG Backend trước khi chạy)
cd booknest-library
mysql -u root -p < database/init.sql

# 2. Khởi chạy Backend (từ thư mục booknest-library/backend/)
cd booknest-library/backend
./gradlew bootRun

# 3. Kiểm tra Backend health
curl -s http://localhost:8080/api/health

# 4. Build kiểm chứng Frontend (từ thư mục booknest-library/frontend/)
cd booknest-library/frontend
npm run build

# 5. Kiểm tra phạm vi sửa & trạng thái Git (từ gốc repository)
git status
git diff --stat 4d18f71
git log --oneline
```

> Lưu ý: nếu `./gradlew` báo `Permission denied` trên macOS, chạy `chmod +x gradlew` trong `booknest-library/backend/`.
