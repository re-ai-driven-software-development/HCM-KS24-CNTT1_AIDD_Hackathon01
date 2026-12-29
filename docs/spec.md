# Đặc tả nghiệp vụ — BookNest Library (Hackathon 01 – Đề 04)

Tài liệu này mô tả đầy đủ thiết kế API, schema bảng lịch sử gia hạn mới, công thức tính phạt/điểm thưởng, toàn bộ trường hợp biên, phạm vi không làm và quyết định tự chọn cho `MINOR_DAMAGE`.

> Quy ước chung: `TODAY` đọc từ cấu hình `booknest.today` (`BOOKNEST_TODAY` trong `.env`, giá trị mặc định của đề `2026-12-22`). Mọi lỗi trả về `{ "error": "..." }` với mã `400`, `404` hoặc `409`. Tiền là số nguyên VND, điểm thưởng là số nguyên `>= 0`.

---

## 1. Thiết kế API

### 1.1. Các API có sẵn (giữ nguyên hành vi, mở rộng lọc ở `GET /api/loans`)

| Method | Path | Tham số / Body | Thành công | Ghi chú |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | — | `200` `{"ok": true, "today": "YYYY-MM-DD"}` | Giữ nguyên |
| `GET` | `/api/books` | — | `200` `{"books": [...]}` | Sắp xếp `id` tăng dần |
| `GET` | `/api/members` | — | `200` `{"members": [...]}` | Sắp xếp `id` tăng dần, có `points` |
| `GET` | `/api/loans` | Query: `status`, `keyword`, `memberId` (đều tùy chọn) | `200` `{"loans": [...]}` | Sắp xếp `id` tăng dần; nâng cấp `keyword` + thêm `memberId` (mục 4.1) |
| `POST` | `/api/loans` | `{"memberId": 1, "bookId": 1, "borrowDate": "YYYY-MM-DD"}` | `201` `{"loan": {...}}` | Giữ nguyên; `dueDate = borrowDate + 14`, tối đa 3 phiếu đang giữ |

### 1.2. Các API mới thiết kế

| Mục | Method | Path | Tham số / Body | Phản hồi thành công |
| --- | --- | --- | --- | --- |
| 4.1 | `POST` | `/api/loans/{id}/pickup` | Không yêu cầu body | `200` `{"loan": {...}}` |
| 4.2 | `POST` | `/api/loans/{id}/renew` | `{"extraDays": <int 1..7>}` | `200` `{"loan": {...}, "fine": <int>, "history": [...]}` |
| 4.2 | `GET` | `/api/loans/{id}/renewals` | — | `200` `{"loanId": <long>, "history": [...]}` |
| 4.3 | `POST` | `/api/loans/{id}/return` | Không bắt buộc; nếu có: `{"condition": "GOOD" \| "MINOR_DAMAGE"}` | `200` `{"loan": {...}}` |
| 4.3 | `GET` | `/api/reports/members` | Query bắt buộc: `from=YYYY-MM-DD&to=YYYY-MM-DD` | `200` `{"from": "...", "to": "...", "members": [...]}` |

**Cấu trúc mỗi phần tử trong `history` (lịch sử gia hạn):**
```json
{
  "id": 1,
  "oldDueDate": "2026-12-19",
  "newDueDate": "2026-12-29",
  "extraDays": 7,
  "fine": 15000,
  "renewedDate": "2026-12-22"
}
```
Danh sách `history` được sắp xếp tăng dần theo `id` (thứ tự thời gian gia hạn).

**Cấu trúc mỗi phần tử trong `members` của báo cáo (`GET /api/reports/members`):**
```json
{
  "memberId": 3,
  "memberName": "Pham Bao Ngoc",
  "returnedCount": 1,
  "lateCount": 1,
  "totalFine": 56000
}
```

---

## 2. Schema bảng lịch sử gia hạn mới (`renewal_history`)

Bảng được khai báo bằng JPA Entity `RenewalHistory` để Hibernate tự tạo khi Backend khởi động trên `init.sql` gốc (`spring.jpa.hibernate.ddl-auto=update`):

| Cột | Kiểu MySQL | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| `id` | `BIGINT` | `PRIMARY KEY AUTO_INCREMENT` | Khóa chính |
| `loan_id` | `BIGINT` | `NOT NULL`, FK → `loans(id)` | Phiếu mượn được gia hạn |
| `old_due_date` | `DATE` | `NOT NULL` | Hạn trả trước khi gia hạn |
| `new_due_date` | `DATE` | `NOT NULL` | Hạn trả mới sau khi gia hạn |
| `extra_days` | `INT` | `NOT NULL` | Số ngày gia hạn thêm (`1..7`) |
| `fine` | `INT` | `NOT NULL` | Tiền phạt quá hạn của riêng lần gia hạn này (VND, `>= 0`) |
| `renewed_date` | `DATE` | `NOT NULL` | Ngày thực hiện gia hạn (`TODAY`) |

> Ghi chú: Do không sửa `init.sql`, bảng `renewal_history` ban đầu sẽ rỗng kể cả với các phiếu mẫu đã có `renewal_count > 0` (`#9`, `#15`, `#17`). Mọi lần gia hạn mới qua API sẽ được lưu vào `renewal_history` và tồn tại bền vững qua các lần tải lại trang. Trường `loan` trong entity `RenewalHistory` gắn `@JsonIgnore` (hoặc ánh xạ qua DTO) để tránh vòng lặp JSON khi serialize.

---

## 3. Bảng công thức phạt & điểm thưởng

Gọi:
- `overdueDays = max(0, DAYS_BETWEEN(dueDate, TODAY))` (tức `TODAY - dueDate`, nếu âm thì tính là `0`; trả đúng hạn là `0`).
- `dailyFine = book.dailyFine` (VND/ngày).
- `bookPrice = book.price` (VND).

### 3.1. Công thức phạt trễ (`calculateLateFine`, dùng chung cho 4.2 và 4.3)

| Số ngày trễ (`overdueDays`) | Công thức thô (`rawFine`) | Sau khi áp trần giá sách |
| --- | --- | --- |
| `0` (chưa quá hạn / đúng hạn) | `0` | `0` |
| `1` đến `3` ngày | `overdueDays × dailyFine` | `min(rawFine, bookPrice)` |
| `>= 4` ngày | `3 × dailyFine + (overdueDays - 3) × (2 × dailyFine)` | `min(rawFine, bookPrice)` |

- Sử dụng kiểu `long` cho phép nhân trung gian trước khi kẹp `min(rawFine, bookPrice)` rồi ép về `int`.
- Mỗi lần tính phạt (khi gia hạn hoặc khi trả) được áp trần độc lập bằng `bookPrice`.

### 3.2. Công thức điểm thưởng & phí hỏng nhẹ khi trả sách (mục 4.3)

| Tình trạng (`condition`) | Số ngày trễ | `damageFee` | `lateFine` | Điểm thay đổi mục tiêu | Điểm mới & `pointsChange` thực tế |
| --- | --- | --- | --- | --- | --- |
| `GOOD` (mặc định) | `0` | `0` | `0` | `+10` | `new = current + 10`, `pointsChange = +10` |
| `GOOD` | `1..3` | `0` | Theo mục 3.1 | `0` | `new = current`, `pointsChange = 0` |
| `GOOD` | `>= 4` | `0` | Theo mục 3.1 | `-10` | `new = max(0, current - 10)`, `pointsChange = new - current` |
| `MINOR_DAMAGE` | `0` | `floorTo1000(price × 20%)` | `0` | `0` (không cộng `+10`) | `new = current`, `pointsChange = 0` |
| `MINOR_DAMAGE` | `1..3` | `floorTo1000(price × 20%)` | Theo mục 3.1 | `0` | `new = current`, `pointsChange = 0` |
| `MINOR_DAMAGE` | `>= 4` | `floorTo1000(price × 20%)` | Theo mục 3.1 | `-10` | `new = max(0, current - 10)`, `pointsChange = new - current` |

Công thức số nguyên cho `floorTo1000(price × 20%)`:
```java
int damageFee = (int) ((((long) bookPrice * 20L) / 100L) / 1000L * 1000L);
```

---

## 4. Yêu cầu chi tiết & toàn bộ trường hợp biên

### 4.1. Sửa lỗi tìm sách, lọc theo thành viên và nhận sách

1. **Tìm theo tên sách (`keyword`):**
   - Cắt khoảng trắng hai đầu (`trim()`) và so sánh **không phân biệt chữ hoa, chữ thường** (`toLowerCase(Locale.ROOT)`).
   - `keyword` rỗng hoặc chỉ chứa khoảng trắng (`"   "`) → coi như không lọc theo từ khóa (trả đầy đủ danh sách phù hợp các bộ lọc khác).
   - Ví dụ `init.sql`: `"harry"` khớp phiếu `#1`, `#6`, `#10`, `#13`, `#14`, `#20`; `"  Clean Code"` khớp phiếu `#2`, `#9`, `#15`.
2. **Lọc theo thành viên (`memberId`):**
   - Kết hợp đồng thời (phép AND) với `status` và `keyword`.
   - `memberId` truyền rỗng (`""`) → coi như không lọc theo thành viên.
   - `memberId` không phải số nguyên dương (ví dụ `"abc"`, `"1.5"`, `"0"`, `"-2"`, `" 1 "`) → `400`.
   - `memberId` là số nguyên dương nhưng không tồn tại trong bảng `members` → `404`.
   - Giao diện có ô `<select>` chọn thành viên ("Tất cả thành viên" + danh sách thành viên) dùng chung với bộ lọc trạng thái và ô tìm sách.
3. **Nhận sách (`POST /api/loans/{id}/pickup`):**
   - `id` không tồn tại → `404`.
   - Chỉ nhận được phiếu ở trạng thái `RESERVED`; các trạng thái `BORROWED`, `RETURNED`, `CANCELLED` → `409`.
   - **Cửa sổ nhận sách 3 ngày:** chỉ hợp lệ khi `borrowDate <= TODAY <= borrowDate + 2` (tính cả 2 đầu mút).
     - Chưa tới ngày nhận (`TODAY < borrowDate`) → `409` (ví dụ `#2`, hẹn `2026-12-24`).
     - Quá hạn giữ sách (`TODAY > borrowDate + 2`) → `409` (ví dụ `#3`, hẹn `2026-12-18`, hết hạn `2026-12-20`).
     - Biên đầu (`TODAY == borrowDate`, ví dụ `#1` hẹn `2026-12-22`) và biên cuối (`TODAY == borrowDate + 2`, ví dụ `#4` hẹn `2026-12-20`) → thành công.
   - Khi thành công: đổi `status = BORROWED`, **giữ nguyên `borrowDate` và `dueDate`**.
   - Giao diện có nút **Nhận sách** cho phiếu `RESERVED`.

### 4.2. Gia hạn phiếu mượn có phạt trễ và lưu lịch sử

1. **Kiểm tra `extraDays` (trả `400` nếu sai):**
   - Thiếu body hoặc thiếu trường `extraDays` → `400`.
   - `extraDays` là `null`, số thực (`2.5`, `3.0` — `JsonNode.isIntegralNumber()` chấp nhận `3` và từ chối `2.5`/`3.0` dạng `DoubleNode`/`DecimalNode`), chuỗi (`"3"`, `"abc"`), boolean (`true`), mảng/object → `400`.
   - `extraDays < 1` hoặc `extraDays > 7` (ví dụ `0`, `-1`, `8`) → `400`.
   - JSON sai cú pháp → `400`.
2. **Kiểm tra phiếu & trạng thái:**
   - Không tìm thấy phiếu `{id}` → `404`.
   - Chỉ gia hạn được phiếu `BORROWED`; `RESERVED`, `RETURNED`, `CANCELLED` → `409`.
3. **Kiểm tra số ngày quá hạn:**
   - `overdueDays == 0`: hợp lệ, `fine = 0`, `newDueDate = oldDueDate + extraDays`.
   - `1 <= overdueDays <= 3`: hợp lệ, phạt `1× dailyFine` mỗi ngày (áp trần `bookPrice`), `newDueDate = TODAY + extraDays`.
   - `4 <= overdueDays <= 5`: hợp lệ, phạt `3× dailyFine + (overdueDays - 3) × 2× dailyFine` (áp trần `bookPrice`), `newDueDate = TODAY + extraDays`.
   - `overdueDays >= 6`: từ chối → `409`. (Ví dụ `#7` quá hạn `7` ngày, `#8` quá hạn `22` ngày).
4. **Kiểm tra số lần gia hạn:**
   - Mỗi phiếu gia hạn tối đa `2` lần. `renewalCount >= 2` → `409` (ví dụ `#9`).
   - Lần thứ 2 (`renewalCount == 1`) vẫn hợp lệ nếu các điều kiện khác thỏa mãn.
5. **Kiểm tra hạn mức gia hạn 10 ngày của thành viên:**
   - Chỉ cộng `renewedDays` của tất cả phiếu đang ở trạng thái **`BORROWED`** của thành viên đó.
   - Phiếu `RETURNED` và `CANCELLED` **không** được tính vào hạn mức.
   - Nếu `totalBorrowedRenewedDays + extraDays > 10` → `409`.
   - Đúng bằng `10` → hợp lệ (ví dụ thành viên 3 có `#9` đang `BORROWED` với `renewedDays = 7`, gia hạn `#10` thêm `3` ngày → `7 + 3 = 10` hợp lệ; thêm `4` ngày → `409`).
6. **Cập nhật khi thành công (trong `@Transactional`):**
   - `loan.dueDate = newDueDate`
   - `loan.renewalCount += 1`
   - `loan.renewedDays += extraDays`
   - `loan.renewalFine += fine`
   - Thêm 1 bản ghi vào bảng `renewal_history`.
   - Trả về `{"loan": updatedLoan, "fine": fine, "history": allHistoryOfLoan}`.
7. **Giao diện:** có thao tác **Gia hạn** (nhập `extraDays` 1..7) và chỗ **xem lịch sử gia hạn** của từng phiếu (gọi `GET /api/loans/{id}/renewals` để lịch sử không mất khi tải lại trang).

### 4.3. Trả sách, điểm thưởng và báo cáo theo thành viên

1. **Trả sách (`POST /api/loans/{id}/return`):**
   - Không tìm thấy phiếu `{id}` → `404`.
   - Chỉ trả được phiếu `BORROWED`; `RESERVED`, `RETURNED`, `CANCELLED` → `409`.
   - `condition`: không bắt buộc (không gửi body, body `{}`, hoặc `"condition": null` đều mặc định `"GOOD"`). Chỉ chấp nhận chuỗi chính xác `"GOOD"` hoặc `"MINOR_DAMAGE"`. Giá trị khác (chuỗi khác, chuỗi rỗng `""`, chữ thường `"good"`, số, boolean, mảng/object) → `400`.
   - Tính `lateFine` theo mục 3.1 (áp trần `bookPrice`, ví dụ `#8` trễ `22` ngày → phạt thô `123.000`, trần `79.000`).
   - Tính `damageFee` và `pointsChange` theo mục 3.2 (điểm thưởng không bao giờ `< 0`, ví dụ `#7` với thành viên 5 có `8` điểm, trễ `7` ngày → còn `0` điểm, `pointsChange = -8`).
   - Trong `@Transactional`: lưu `lateFine`, `damageFee`, `pointsChange`, `returnCondition`, `returnedDate = TODAY`, `status = RETURNED`; cập nhật `member.points`.
   - Sau khi `RETURNED`, gọi nhận sách (`/pickup`), gia hạn (`/renew`), hoặc trả lại (`/return`) đều trả `409`.
   - Trả về `{"loan": updatedLoan}` (đã có `status`, `lateFine`, `damageFee`, `pointsChange`, `returnCondition`, `returnedDate`).
2. **Báo cáo theo thành viên (`GET /api/reports/members`):**
   - Bắt buộc đủ cả `from` và `to` dạng `YYYY-MM-DD`.
   - Thiếu `from` hoặc `to`, sai định dạng (ví dụ `2026/12/01`, `2026-12-1`, `abc`), ngày không tồn tại trên lịch (ví dụ `2026-02-30`, `2026-13-01`), hoặc `from > to` → `400`.
   - Chú ý với `LocalDate.parse`: phải dùng `DateTimeFormatter.ofPattern("uuuu-MM-dd").withResolverStyle(ResolverStyle.STRICT)` kèm regex `^\d{4}-\d{2}-\d{2}$` (vì `LocalDate.parse` mặc định dùng `ResolverStyle.SMART`, sẽ tự chỉnh `2026-02-30` thành `2026-02-28` thay vì báo lỗi `400`).
   - Khoảng ngày **tính cả `from` và `to`** (`from <= returnedDate <= to`).
   - Chỉ tính các phiếu có `status == RETURNED`.
   - Chỉ hiển thị thành viên có **ít nhất 1 phiếu trả** trong khoảng ngày đó.
   - `returnedCount`: tổng số phiếu `RETURNED` trong khoảng của thành viên.
   - `lateCount`: số phiếu có `returnedDate > dueDate` (trả sau hạn trả).
   - `totalFine`: tổng `renewalFine + lateFine` của các phiếu đó. **KHÔNG cộng `damageFee`**.
   - **Sắp xếp theo `memberId` tăng dần. Không xếp hạng.**
   - Đối chiếu ví dụ đề (`from=2026-12-01&to=2026-12-21` trên `init.sql`):
     - Thành viên 1: `returnedCount = 1` (`#16`), `lateCount = 0`, `totalFine = 0`.
     - Thành viên 2: `returnedCount = 1` (`#15`), `lateCount = 1`, `totalFine = 70000`.
     - Thành viên 3: `returnedCount = 1` (`#17`), `lateCount = 1`, `totalFine = 56000` (`16000 + 40000`).
     - Thành viên 4: `returnedCount = 1` (`#14`), `lateCount = 1`, `totalFine = 10000`.
     - Thành viên 5: không có phiếu trả trong khoảng → không xuất hiện.
   - Giao diện có chỗ chọn `from`, `to`, nút xem báo cáo và bảng kết quả (ghi rõ không xếp hạng, tổng phạt không gồm phí hỏng nhẹ).

---

## 5. Quyết định nghiệp vụ tự chọn cho `MINOR_DAMAGE` (mục 4.3)

1. **Câu hỏi:**
   Khi thành viên trả sách ở tình trạng hỏng nhẹ (`condition = "MINOR_DAMAGE"`), thư viện có thu phí bồi thường hỏng nhẹ (`damageFee`) không, thu bao nhiêu, cách làm tròn thế nào, có cộng/trừ điểm thưởng (`pointsChange`) ra sao, và phí này có tính vào `totalFine` của báo cáo theo thành viên không?
2. **Quyết định:**
   - **Thu phí hỏng nhẹ:** `damageFee = 20%` giá sách (`book.price`), **làm tròn xuống bội số `1.000` VND** bằng phép toán số nguyên:
     `damageFee = ((price * 20 / 100) / 1000) * 1000` (trường hợp dữ liệu khác có sách giá `< 5.000` VND thì `damageFee = 0`).
   - **Ảnh hưởng điểm thưởng:**
     - **Không cộng `+10` điểm** dù trả đúng hạn hay trước hạn (`overdueDays == 0` → `pointsChange = 0`).
     - Trễ `1..3` ngày: không cộng, không trừ (`pointsChange = 0`).
     - Nếu trễ `>= 4` ngày: **vẫn trừ `10` điểm** như bình thường, có sàn `0` (`newPoints = max(0, currentPoints - 10)`).
   - **Báo cáo theo thành viên:** `damageFee` lưu riêng ở cột `loans.damage_fee`, **không cộng vào `totalFine`** (đúng yêu cầu đề bài: `totalFine = renewalFine + lateFine`).
   - **Phạt trễ (`lateFine`):** vẫn tính độc lập theo công thức mục 3.1 (áp trần giá sách).
3. **Lý do:**
   - Mức `20%` giá sách đủ bù chi phí sửa chữa/bảo quản (bọc lại bìa, dán gáy, thay nhãn) nhưng nhẹ hơn nhiều so với bồi thường mất sách (`100%`).
   - Làm tròn xuống bội số `1.000` VND phù hợp thực tế thanh toán tiền mặt VND, tránh số lẻ khó thu và đảm bảo tiền luôn là số nguyên.
   - Không thưởng `+10` điểm vì sách trả về không còn nguyên vẹn, nhưng vẫn trừ `10` điểm nếu trễ `>= 4` ngày để không vô hiệu hóa chế tài trả quá hạn.
4. **Ca kiểm cụ thể từ `init.sql` (với `TODAY = 2026-12-22`):**
   - **Ca chính (đúng hạn, kiểm tra cả làm tròn xuống và không cộng `+10` điểm):**
     - Đầu vào: `POST /api/loans/5/return` với body `{"condition": "MINOR_DAMAGE"}`.
     - Dữ liệu gốc `init.sql`: phiếu `#5`, sách `#2` (`How to Win Friends and Influence People`, `price = 86000`), thành viên `#1` (`Nguyen Thu Trang`, `points = 40`), `borrow_date = 2026-12-10`, `due_date = 2026-12-24`, `status = BORROWED`.
     - Tính toán: `overdueDays = 0` → `lateFine = 0`; `20% × 86.000 = 17.200` → làm tròn xuống bội số `1.000` = `17.000` (`damageFee = 17000`); không cộng `+10` → `pointsChange = 0`, điểm thành viên `#1` giữ nguyên `40`.
     - Kết quả kỳ vọng: HTTP `200`, `status = "RETURNED"`, `returnCondition = "MINOR_DAMAGE"`, `returnedDate = "2026-12-22"`, `lateFine = 0`, `damageFee = 17000`, `pointsChange = 0`, thành viên `#1` còn `40` điểm; khi xem báo cáo `from=2026-12-22&to=2026-12-22`, thành viên `#1` có `returnedCount = 1`, `lateCount = 0`, `totalFine = 0` (không cộng `17.000`).
   - *(Tham khảo thêm ca trễ >= 4 ngày — phiếu `#8`, sách `#1` giá `79.000`, thành viên `#4` `25` điểm, trễ `22` ngày: `damageFee = floor(15.800) = 15.000`, `lateFine = 79.000` (chạm trần giá sách), `pointsChange = -10`, thành viên `#4` còn `15` điểm.)*

---

## 6. Phạm vi không làm (Out of Scope)

- Không quản lý số bản sách tồn kho của mỗi đầu sách (đề quy định mỗi đầu sách có nhiều bản).
- Không xây dựng đăng nhập, phân quyền, JWT hoặc tài khoản người dùng.
- Không thêm chức năng hủy phiếu (`CANCELLED`), xóa phiếu, sửa/xóa sách hoặc sửa/xóa thành viên.
- Không sửa `booknest-library/database/init.sql`, `sample-agent.diff` hoặc giá trị `BOOKNEST_TODAY` trong `.env`.
- Không tự tạo dữ liệu lịch sử gia hạn giả cho các phiếu mẫu cũ (`#9`, `#15`, `#17`) trong `init.sql`.
- Không thêm xếp hạng (ranking), biểu đồ phức tạp hoặc sắp xếp tùy biến trong báo cáo thành viên (chỉ sắp xếp `memberId` tăng dần).
- Không cộng `damageFee` vào `totalFine` của báo cáo theo thành viên.
- Không cài thêm thư viện UI/CSS framework hay thư viện validation nặng khi Spring/React có sẵn đã đủ đáp ứng.

---

## 7. Thiết kế giao diện & Tiêu chuẩn WCAG 2.1 AA

### 7.1. Bố cục giao diện & tương tác

- **Cấu trúc 2 tab** (`role="tablist"` / `role="tab"` / `role="tabpanel"`):
  1. **Quản lý phiếu mượn:** form đặt giữ sách (`CreateLoanForm`) và bảng danh sách phiếu mượn kèm bộ lọc kết hợp trạng thái, thành viên, tên sách (`LoanTable`, debounce `250ms` cho ô tìm từ khóa).
  2. **Báo cáo theo thành viên:** bộ chọn khoảng ngày trả sách và bảng tổng hợp theo thành viên (`MemberReport`).
- **Hệ thống modal & thông báo:** các thao tác **Gia hạn** (`RenewLoanModal`), **Trả sách** (`ReturnLoanModal`) và **Lịch sử** (`RenewalHistoryModal`) hiển thị qua hộp thoại giữa màn hình (`role="dialog"`, `aria-modal="true"`, đóng bằng nút `×`, click nền ngoài hoặc phím `Escape`), kết hợp thông báo nổi (`ToastBanner`).
- **Định dạng ngày & kiểm tra trực tiếp (inline validation):** toàn bộ ngày hiển thị đồng bộ theo chuẩn `DD/MM/YYYY` trong khi payload/query API giữ chuẩn ISO `YYYY-MM-DD`; kiểm tra tức thời ngày hẹn lấy (`borrowDate >= TODAY`) và khoảng ngày báo cáo (đủ `from`/`to`, `from <= to`).

### 7.2. Bảng thông số màu & chuẩn khả năng truy cập (WCAG 2.1 AA >= 4.5:1)

Bảng màu tối giản, loại bỏ các cặp màu sát hoặc hụt ngưỡng `4.5:1` (như chữ phụ `#64748b` hay chữ nút hổ phách `#b45309` khi hover) để mọi văn bản thường đều đạt chuẩn WCAG 1.4.3 Level AA:

| Thành phần UI | Màu chữ mới (thay đổi từ) | Màu nền (tĩnh / `:hover`) | Tương phản đạt được | Chuẩn WCAG 2.1 |
| --- | --- | --- | --- | --- |
| Văn bản chính (`body`, `.card`) | `#1e293b` *(giữ nguyên)* | `#f8fafc` / `#ffffff` | `13.98:1` / `14.63:1` | AA & AAA |
| Văn bản phụ (`.meta`, `.muted`) | `#475569` *(nâng từ `#64748b`)* | `#f8fafc` / `#ffffff` | `7.24:1` / `7.58:1` | AA & AAA |
| Tiêu đề & tab đang chọn (`h1`, `.tab-btn.active`) | `#0f766e` *(giữ nguyên)* | `#f8fafc` / `#ffffff` | `5.23:1` / `5.47:1` | AA (>= 4.5:1) |
| Nút chính (`button`) | `#ffffff` *(giữ nguyên)* | `#0f766e` / `#0d625b` | `5.47:1` / `6.70:1` | AA (>= 4.5:1) |
| Nút **Nhận sách** (`.btn-pickup`) | `#115e59` *(nâng từ `#0f766e`)* | `#f0fdfa` / `#ccfbf1` | `7.27:1` / `6.73:1` | AA (>= 4.5:1) |
| Nút **Gia hạn** (`.btn-renew`) | `#1d4ed8` *(giữ nguyên)* | `#eff6ff` / `#dbeafe` | `6.16:1` / `5.49:1` | AA (>= 4.5:1) |
| Nút **Trả sách** (`.btn-return`) & `.sub-note` | `#92400e` *(nâng từ `#b45309`)* | `#fffbeb` / `#fef3c7` (`#ffffff`) | `6.84:1` / `6.37:1` (`7.09:1`) | AA (>= 4.5:1) |
| Nút **Tạo phiếu** (`.btn-create`) | `#9a3412` *(nâng từ `#c2410c`)* | `#fff7ed` / `#ffedd5` | `6.88:1` / `6.38:1` | AA (>= 4.5:1) |
| Nút **Lịch sử** (`.btn-history`) | `#334155` *(giữ nguyên)* | `#f8fafc` / `#e2e8f0` | `9.90:1` / `8.40:1` | AA & AAA |
| Thông báo lỗi (`.field-error`, `.banner.err`) | `#991b1b` *(nâng `.field-error` từ `#b91c1c`)* | `#ffffff` / `#fef2f2` | `8.31:1` / `7.60:1` | AA & AAA |

- Nâng viền ô nhập/chọn từ `#cbd5e1` lên `#94a3b8` (hover `#64748b`), bổ sung đường viền `:focus-visible` rõ nét cho toàn bộ button/tab/control, gắn `<th scope="col">` cho mọi bảng dữ liệu, `aria-label` cho các bộ lọc, và tôn trọng `@media (prefers-reduced-motion: reduce)`.
