# PHIẾU NỘP BÀI – HACKATHON 01

- **Mã đề:** 04
- **Họ và tên:** Lu Nhựt Đình
- **Lớp:** HCM-KS24-CNTT1
- **Link repository GitHub:** https://github.com/re-ai-driven-software-development/HCM-KS24-CNTT1_AIDD_Hackathon01
- **Hệ điều hành:** macOS
- **Phiên bản Java, Node.js:** OpenJDK `17.0.18` (Homebrew), Node.js `v24.11.0`

---

## 1. Tài liệu chuẩn bị trước khi giao việc cho agent (mục 4.5)

- `AGENTS.md`: quy ước dự án cho agent (kiến trúc phân lớp Backend & modular React Frontend, tiêu chuẩn UI/Accessibility WCAG 2.1 AA, format lỗi `{"error": "..."}` với `400`/`404`/`409`, đọc `TODAY` từ `BOOKNEST_TODAY`, không hardcode dữ liệu mẫu, tiền số nguyên VND, điểm không âm, bảo toàn `sample-agent.diff` và `database/init.sql`, bảng mới tự tạo qua `ddl-auto=update`, lệnh kiểm chứng).
- `docs/spec.md`: đặc tả đầy đủ `4.1`, `4.2`, `4.3` (API, schema bảng `renewal_history`, công thức phạt/điểm, toàn bộ trường hợp biên, mục **6. Phạm vi không làm** và mục **7. Thiết kế giao diện & Tiêu chuẩn WCAG 2.1 AA**).
  - **Quyết định tự chọn cho trường hợp sách hỏng nhẹ (`MINOR_DAMAGE`, mục 4.3):** nằm tại **`docs/spec.md` — Mục 5 (`Quyết định nghiệp vụ tự chọn cho MINOR_DAMAGE`)**. Tóm tắt: thu phí `20%` giá sách (làm tròn xuống bội số `1.000` VND bằng số nguyên), không cộng `+10` điểm dù trả đúng hạn, nếu trễ `>= 4` ngày vẫn trừ `10` điểm với sàn `0`; `damageFee` lưu riêng, không cộng vào `totalFine` của báo cáo.
- `docs/plan.md`: kế hoạch chia 6 bước nhỏ (`4.1` → `4.2` → `4.3` → phản biện `sample-agent.diff` → kiểm thử toàn diện & bàn giao → refactor modular Frontend & chuẩn hóa tương phản WCAG 2.1 AA), mỗi bước ghi rõ file dự kiến sửa và cách kiểm chứng.

---

## 2. Bằng chứng chạy thật – mục 4.1 (Tìm sách, lọc theo thành viên, nhận sách)

Kiểm chứng trên `database/init.sql` gốc (`TODAY = 2026-12-22`), sau khi dừng Backend cũ → nạp lại `init.sql` → khởi động lại Backend bằng `./gradlew bootRun`:

```shell
curl -s http://localhost:8080/api/health
mysql -u root -p -e "USE booknest_db; SHOW TABLES;"

curl -s "http://localhost:8080/api/loans?keyword=harry"
curl -s "http://localhost:8080/api/loans?keyword=%20%20Clean%20Code"
curl -s "http://localhost:8080/api/loans?keyword=%20%20%20"
curl -s "http://localhost:8080/api/loans?status=BORROWED&memberId=1"
curl -s "http://localhost:8080/api/loans?memberId=0"
curl -s "http://localhost:8080/api/loans?memberId=abc"
curl -s "http://localhost:8080/api/loans?memberId=1.5"
curl -s "http://localhost:8080/api/loans?memberId=999"
curl -s -X POST http://localhost:8080/api/loans/2/pickup
curl -s -X POST http://localhost:8080/api/loans/3/pickup
curl -s -X POST http://localhost:8080/api/loans/5/pickup
curl -s -X POST http://localhost:8080/api/loans/999/pickup
curl -s -X POST http://localhost:8080/api/loans/1/pickup
curl -s -X POST http://localhost:8080/api/loans/4/pickup
curl -s -X POST http://localhost:8080/api/loans -H "Content-Type: application/json" \
  -d '{"memberId":1,"bookId":1,"borrowDate":"2026-12-24"}'
```

```text
=== HEALTH & TABLES ===
GET /api/health -> HTTP 200 {"ok": true, "today": "2026-12-22"}
+-----------------------+
| Tables_in_booknest_db |
+-----------------------+
| books                 |
| loans                 |
| members               |
| renewal_history       |
+-----------------------+

=== SECTION 4.1 ===
GET /api/loans?keyword=harry -> HTTP 200 count=6 ids=[1, 6, 10, 13, 14, 20]
GET /api/loans?keyword=%20%20Clean%20Code -> HTTP 200 count=3 ids=[2, 9, 15]
GET /api/loans?keyword=%20%20%20 -> HTTP 200 count=20 ids=[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
GET /api/loans?status=BORROWED&memberId=1 -> HTTP 200 count=1 ids=[5]
GET /api/loans?memberId=0 -> HTTP 400 {"error": "memberId must be a positive integer"}
GET /api/loans?memberId=abc -> HTTP 400 {"error": "memberId must be a positive integer"}
GET /api/loans?memberId=1.5 -> HTTP 400 {"error": "memberId must be a positive integer"}
GET /api/loans?memberId=999 -> HTTP 404 {"error": "Member not found"}
POST /api/loans/2/pickup -> HTTP 409 {"error": "Pickup is only allowed within 3 days from borrowDate"}
POST /api/loans/3/pickup -> HTTP 409 {"error": "Pickup is only allowed within 3 days from borrowDate"}
POST /api/loans/5/pickup -> HTTP 409 {"error": "Only RESERVED loans can be picked up"}
POST /api/loans/999/pickup -> HTTP 404 {"error": "Loan not found"}
POST /api/loans/1/pickup -> HTTP 200 id=1 status=BORROWED borrowDate=2026-12-22 dueDate=2027-01-05
POST /api/loans/4/pickup -> HTTP 200 id=4 status=BORROWED borrowDate=2026-12-20 dueDate=2027-01-03
POST /api/loans (member 1 limit 3) -> HTTP 409 {"error": "A member holds at most 3 loans (RESERVED or BORROWED)"}
```

**Output nguyên bản `curl -i` (ca tiêu biểu `pickup #1` trên `init.sql` gốc):**

```text
$ curl -i -X POST http://localhost:8080/api/loans/1/pickup
HTTP/1.1 200
Vary: Origin
Vary: Access-Control-Request-Method
Vary: Access-Control-Request-Headers
Content-Type: application/json
Transfer-Encoding: chunked
Date: Tue, 29 Dec 2026 07:32:12 GMT

{"loan":{"id":1,"book":{"id":3,"title":"Harry Potter and the Chamber of Secrets","author":"J.K. Rowling","price":150000,"dailyFine":5000},"member":{"id":1,"fullName":"Nguyen Thu Trang","points":40},"borrowDate":"2026-12-22","dueDate":"2027-01-05","status":"BORROWED","renewalCount":0,"renewedDays":0,"renewalFine":0,"lateFine":0,"damageFee":0,"pointsChange":0,"returnCondition":null,"returnedDate":null}}
```

---

## 3. Bằng chứng chạy thật – mục 4.2 (Gia hạn và lịch sử)

*Đã dừng Backend → nạp lại `database/init.sql` gốc → khởi động lại Backend trước khi chạy bộ ca `TODAY=2026-12-22`. Với 2 ca quá hạn 4 và 5 ngày, mỗi ca đều dừng Backend → nạp lại `init.sql` gốc → chạy tạm bằng biến môi trường `BOOKNEST_TODAY` (không sửa `.env`).*

```shell
curl -s -X POST http://localhost:8080/api/loans/5/renew -H "Content-Type: application/json" -d '{"extraDays":3}'
curl -s -X POST http://localhost:8080/api/loans/5/renew -H "Content-Type: application/json" -d '{"extraDays":2}'
curl -s -X POST http://localhost:8080/api/loans/5/renew -H "Content-Type: application/json" -d '{"extraDays":1}'
curl -s -X POST http://localhost:8080/api/loans/6/renew -H "Content-Type: application/json" -d '{"extraDays":7}'
curl -s -X POST http://localhost:8080/api/loans/7/renew -H "Content-Type: application/json" -d '{"extraDays":1}'
curl -s -X POST http://localhost:8080/api/loans/9/renew -H "Content-Type: application/json" -d '{"extraDays":1}'
curl -s -X POST http://localhost:8080/api/loans/10/renew -H "Content-Type: application/json" -d '{"extraDays":4}'
curl -s -X POST http://localhost:8080/api/loans/10/renew -H "Content-Type: application/json" -d '{"extraDays":3}'
curl -s -X POST http://localhost:8080/api/loans/11/renew
curl -s -X POST http://localhost:8080/api/loans/11/renew -H "Content-Type: application/json" -d '{"extraDays":2.5}'
curl -s -X POST http://localhost:8080/api/loans/11/renew -H "Content-Type: application/json" -d '{"extraDays":"3"}'
curl -s -X POST http://localhost:8080/api/loans/11/renew -H "Content-Type: application/json" -d '{"extraDays":"abc"}'
curl -s -X POST http://localhost:8080/api/loans/11/renew -H "Content-Type: application/json" -d '{"extraDays":0}'
curl -s -X POST http://localhost:8080/api/loans/11/renew -H "Content-Type: application/json" -d '{"extraDays":8}'
curl -s -X POST http://localhost:8080/api/loans/1/renew -H "Content-Type: application/json" -d '{"extraDays":1}'
curl -s -X POST http://localhost:8080/api/loans/12/renew -H "Content-Type: application/json" -d '{"extraDays":1}'
curl -s -X POST http://localhost:8080/api/loans/13/renew -H "Content-Type: application/json" -d '{"extraDays":1}'
curl -s -X POST http://localhost:8080/api/loans/999/renew -H "Content-Type: application/json" -d '{"extraDays":1}'
curl -s http://localhost:8080/api/loans/6/renewals

# Kiểm chứng quá hạn 4 ngày (override env, không sửa .env):
BOOKNEST_TODAY=2026-12-23 ./gradlew bootRun --no-daemon -q
curl -s -X POST http://localhost:8080/api/loans/6/renew -H "Content-Type: application/json" -d '{"extraDays":2}'

# Kiểm chứng quá hạn 5 ngày (reset init.sql, override env, không sửa .env):
BOOKNEST_TODAY=2026-12-24 ./gradlew bootRun --no-daemon -q
curl -s -X POST http://localhost:8080/api/loans/6/renew -H "Content-Type: application/json" -d '{"extraDays":2}'
```

```text
=== SECTION 4.2 (TODAY=2026-12-22) ===
POST /api/loans/5/renew {"extraDays":3} -> HTTP 200 id=5 dueDate=2026-12-27 renewalCount=1 renewedDays=3 renewalFine=0 fine=0 historyLen=1
POST /api/loans/5/renew {"extraDays":2} -> HTTP 200 id=5 dueDate=2026-12-29 renewalCount=2 renewedDays=5 renewalFine=0 fine=0 historyLen=2
POST /api/loans/5/renew {"extraDays":1} (lan 3) -> HTTP 409 {"error": "A loan can be renewed at most 2 times"}
POST /api/loans/6/renew {"extraDays":7} (tre 3 ngay) -> HTTP 200 id=6 dueDate=2026-12-29 renewalCount=1 renewedDays=7 renewalFine=15000 fine=15000 historyLen=1
POST /api/loans/7/renew {"extraDays":1} (tre 7 ngay) -> HTTP 409 {"error": "Loans overdue by more than 5 days cannot be renewed"}
POST /api/loans/9/renew {"extraDays":1} (da 2 lan) -> HTTP 409 {"error": "A loan can be renewed at most 2 times"}
POST /api/loans/10/renew {"extraDays":4} (vuot 10 ngay) -> HTTP 409 {"error": "Total renewed days across BORROWED loans cannot exceed 10 days"}
POST /api/loans/10/renew {"extraDays":3} (dung 10 ngay) -> HTTP 200 id=10 dueDate=2026-12-29 renewalCount=1 renewedDays=3 renewalFine=0 fine=0 historyLen=1
POST /api/loans/11/renew (thieu body) -> HTTP 400 {"error": "extraDays must be an integer between 1 and 7"}
POST /api/loans/11/renew {"extraDays":2.5} -> HTTP 400 {"error": "extraDays must be an integer between 1 and 7"}
POST /api/loans/11/renew {"extraDays":"3"} -> HTTP 400 {"error": "extraDays must be an integer between 1 and 7"}
POST /api/loans/11/renew {"extraDays":"abc"} -> HTTP 400 {"error": "extraDays must be an integer between 1 and 7"}
POST /api/loans/11/renew {"extraDays":0} -> HTTP 400 {"error": "extraDays must be an integer between 1 and 7"}
POST /api/loans/11/renew {"extraDays":8} -> HTTP 400 {"error": "extraDays must be an integer between 1 and 7"}
POST /api/loans/1/renew {"extraDays":1} -> HTTP 409 {"error": "Only BORROWED loans can be renewed"}
POST /api/loans/12/renew {"extraDays":1} -> HTTP 409 {"error": "Only BORROWED loans can be renewed"}
POST /api/loans/13/renew {"extraDays":1} -> HTTP 409 {"error": "Only BORROWED loans can be renewed"}
POST /api/loans/999/renew {"extraDays":1} -> HTTP 404 {"error": "Loan not found"}
GET /api/loans/6/renewals -> HTTP 200 {"history": [{"id": 3, "oldDueDate": "2026-12-19", "newDueDate": "2026-12-29", "extraDays": 7, "fine": 15000, "renewedDate": "2026-12-22"}], "loanId": 6}
BOOKNEST_TODAY=2026-12-23 (qua han 4 ngay) POST /api/loans/6/renew {"extraDays":2} -> HTTP 200 fine=25000 renewalFine=25000 dueDate=2026-12-25
BOOKNEST_TODAY=2026-12-24 (qua han 5 ngay) POST /api/loans/6/renew {"extraDays":2} -> HTTP 200 fine=35000 renewalFine=35000 dueDate=2026-12-26
```

**Output nguyên bản `curl -i` (ca tiêu biểu `renew #6 +7` trên `init.sql` gốc):**

```text
$ curl -i -X POST http://localhost:8080/api/loans/6/renew -H "Content-Type: application/json" -d '{"extraDays":7}'
HTTP/1.1 200
Vary: Origin
Vary: Access-Control-Request-Method
Vary: Access-Control-Request-Headers
Content-Type: application/json
Transfer-Encoding: chunked
Date: Tue, 29 Dec 2026 07:32:12 GMT

{"history":[{"id":1,"oldDueDate":"2026-12-19","newDueDate":"2026-12-29","extraDays":7,"fine":15000,"renewedDate":"2026-12-22"}],"loan":{"id":6,"book":{"id":7,"title":"Harry Potter and the Prisoner of Azkaban","author":"J.K. Rowling","price":160000,"dailyFine":5000},"member":{"id":2,"fullName":"Le Minh Khoa","points":15},"borrowDate":"2026-12-05","dueDate":"2026-12-29","status":"BORROWED","renewalCount":1,"renewedDays":7,"renewalFine":15000,"lateFine":0,"damageFee":0,"pointsChange":0,"returnCondition":null,"returnedDate":null},"fine":15000}
```

---

## 4. Bằng chứng chạy thật – mục 4.3 (Trả sách và báo cáo)

*Đã dừng Backend → nạp lại `database/init.sql` gốc → khởi động lại Backend (`TODAY=2026-12-22`) trước khi chạy nhóm `GOOD & REPORT`; sau đó dừng Backend → nạp lại `init.sql` gốc → khởi động lại Backend để chạy ca `MINOR_DAMAGE`. Cuối cùng đã reset lại `init.sql` gốc (`FINAL_DB_RESET_OK`) và bật lại Backend mặc định.*

```shell
curl -s -X POST http://localhost:8080/api/loans/5/return
curl -s -X POST http://localhost:8080/api/loans/6/return -H "Content-Type: application/json" -d '{"condition":"GOOD"}'
curl -s -X POST http://localhost:8080/api/loans/7/return -H "Content-Type: application/json" -d '{"condition":"GOOD"}'
curl -s -X POST http://localhost:8080/api/loans/8/return -H "Content-Type: application/json" -d '{"condition":"GOOD"}'
curl -s -X POST http://localhost:8080/api/loans/5/pickup
curl -s -X POST http://localhost:8080/api/loans/5/renew -H "Content-Type: application/json" -d '{"extraDays":1}'
curl -s -X POST http://localhost:8080/api/loans/5/return -H "Content-Type: application/json" -d '{}'
curl -s -X POST http://localhost:8080/api/loans/9/return -H "Content-Type: application/json" -d '{"condition":"BAD"}'
curl -s -X POST http://localhost:8080/api/loans/1/return -H "Content-Type: application/json" -d '{}'
curl -s -X POST http://localhost:8080/api/loans/12/return -H "Content-Type: application/json" -d '{}'
curl -s -X POST http://localhost:8080/api/loans/999/return -H "Content-Type: application/json" -d '{}'
curl -s "http://localhost:8080/api/reports/members?from=2026-12-01&to=2026-12-21"
curl -s "http://localhost:8080/api/reports/members?to=2026-12-21"
curl -s "http://localhost:8080/api/reports/members?from=2026-02-30&to=2026-12-21"
curl -s "http://localhost:8080/api/reports/members?from=2026-12-22&to=2026-12-01"

# Reset lại init.sql gốc rồi kiểm chứng MINOR_DAMAGE:
curl -s -X POST http://localhost:8080/api/loans/5/return -H "Content-Type: application/json" -d '{"condition":"MINOR_DAMAGE"}'
curl -s "http://localhost:8080/api/reports/members?from=2026-12-22&to=2026-12-22"
```

```text
=== SECTION 4.3 (GOOD & REPORT) ===
POST /api/loans/5/return (no body -> GOOD) -> HTTP 200 id=5 status=RETURNED cond=GOOD lateFine=0 damageFee=0 pointsChange=10 memberPoints=50
POST /api/loans/6/return {"condition":"GOOD"} -> HTTP 200 id=6 status=RETURNED cond=GOOD lateFine=15000 damageFee=0 pointsChange=0 memberPoints=15
POST /api/loans/7/return {"condition":"GOOD"} -> HTTP 200 id=7 status=RETURNED cond=GOOD lateFine=33000 damageFee=0 pointsChange=-8 memberPoints=0
POST /api/loans/8/return {"condition":"GOOD"} -> HTTP 200 id=8 status=RETURNED cond=GOOD lateFine=79000 damageFee=0 pointsChange=-10 memberPoints=15
POST /api/loans/5/pickup (sau RETURNED) -> HTTP 409 {"error": "Only RESERVED loans can be picked up"}
POST /api/loans/5/renew {"extraDays":1} (sau RETURNED) -> HTTP 409 {"error": "Only BORROWED loans can be renewed"}
POST /api/loans/5/return {} (sau RETURNED) -> HTTP 409 {"error": "Only BORROWED loans can be returned"}
POST /api/loans/9/return {"condition":"BAD"} -> HTTP 400 {"error": "condition must be GOOD or MINOR_DAMAGE"}
POST /api/loans/1/return {} -> HTTP 409 {"error": "Only BORROWED loans can be returned"}
POST /api/loans/12/return {} -> HTTP 409 {"error": "Only BORROWED loans can be returned"}
POST /api/loans/999/return {} -> HTTP 404 {"error": "Loan not found"}
GET /api/reports/members?from=2026-12-01&to=2026-12-21 -> HTTP 200 {"from": "2026-12-01", "to": "2026-12-21", "members": [{"memberId": 1, "memberName": "Nguyen Thu Trang", "returnedCount": 1, "lateCount": 0, "totalFine": 0}, {"memberId": 2, "memberName": "Le Minh Khoa", "returnedCount": 1, "lateCount": 1, "totalFine": 70000}, {"memberId": 3, "memberName": "Pham Bao Ngoc", "returnedCount": 1, "lateCount": 1, "totalFine": 56000}, {"memberId": 4, "memberName": "Tran Duc Huy", "returnedCount": 1, "lateCount": 1, "totalFine": 10000}]}
GET /api/reports/members?to=2026-12-21 -> HTTP 400 {"error": "from must be a valid YYYY-MM-DD date"}
GET /api/reports/members?from=2026-02-30&to=2026-12-21 -> HTTP 400 {"error": "from is not a valid calendar date"}
GET /api/reports/members?from=2026-12-22&to=2026-12-01 -> HTTP 400 {"error": "from date must not be after to date"}

=== SECTION 4.3 (MINOR_DAMAGE) ===
POST /api/loans/5/return {"condition":"MINOR_DAMAGE"} -> HTTP 200 id=5 status=RETURNED cond=MINOR_DAMAGE lateFine=0 damageFee=17000 pointsChange=0 memberPoints=40
GET /api/reports/members?from=2026-12-22&to=2026-12-22 -> HTTP 200 {"members": [{"memberId": 1, "memberName": "Nguyen Thu Trang", "returnedCount": 1, "lateCount": 0, "totalFine": 0}], "to": "2026-12-22", "from": "2026-12-22"}

FINAL_DB_RESET_OK
```

**Output nguyên bản `curl -i` (ca tiêu biểu `return #5 MINOR_DAMAGE` và báo cáo `2026-12-01..2026-12-21` trên `init.sql` gốc):**

```text
$ curl -i -X POST http://localhost:8080/api/loans/5/return -H "Content-Type: application/json" -d '{"condition":"MINOR_DAMAGE"}'
HTTP/1.1 200
Vary: Origin
Vary: Access-Control-Request-Method
Vary: Access-Control-Request-Headers
Content-Type: application/json
Transfer-Encoding: chunked
Date: Tue, 29 Dec 2026 07:32:12 GMT

{"loan":{"id":5,"book":{"id":2,"title":"How to Win Friends and Influence People","author":"Dale Carnegie","price":86000,"dailyFine":3000},"member":{"id":1,"fullName":"Nguyen Thu Trang","points":40},"borrowDate":"2026-12-10","dueDate":"2026-12-24","status":"RETURNED","renewalCount":0,"renewedDays":0,"renewalFine":0,"lateFine":0,"damageFee":17000,"pointsChange":0,"returnCondition":"MINOR_DAMAGE","returnedDate":"2026-12-22"}}

$ curl -i "http://localhost:8080/api/reports/members?from=2026-12-01&to=2026-12-21"
HTTP/1.1 200
Vary: Origin
Vary: Access-Control-Request-Method
Vary: Access-Control-Request-Headers
Content-Type: application/json
Transfer-Encoding: chunked
Date: Tue, 29 Dec 2026 07:32:12 GMT

{"members":[{"memberId":1,"memberName":"Nguyen Thu Trang","returnedCount":1,"lateCount":0,"totalFine":0},{"memberId":2,"memberName":"Le Minh Khoa","returnedCount":1,"lateCount":1,"totalFine":70000},{"memberId":3,"memberName":"Pham Bao Ngoc","returnedCount":1,"lateCount":1,"totalFine":56000},{"memberId":4,"memberName":"Tran Duc Huy","returnedCount":1,"lateCount":1,"totalFine":10000}],"to":"2026-12-21","from":"2026-12-01"}
```

---

## 5. Phản biện mã agent – mục 4.4 (`sample-agent.diff`)

| STT | Đoạn mã lỗi | Hậu quả khi chạy thật (ví dụ bằng dữ liệu mẫu) | Cách sửa đúng |
| --- | ----------- | ---------------------------------------------- | ------------- |
| 1 | `LoanService.renewLoan` (ngay sau `Loan loan = findLoan(loanId);`): **thiếu kiểm tra trạng thái `loan.getStatus() != LoanStatus.BORROWED`**. | Phiếu `RESERVED` hoặc `CANCELLED` (chưa quá hạn trên 5 ngày) vẫn gia hạn thành công với HTTP `200` thay vì `409`. Ví dụ trên `init.sql` (`TODAY = 2026-12-22`): `POST /api/loans/1/renew {"extraDays":3}` gia hạn được phiếu `#1` đang `RESERVED` (hạn `2027-01-05` bị đẩy thành `2027-01-08`), và tương tự phiếu `#12` đang `CANCELLED` (hạn `2026-12-29` bị đẩy thành `2027-01-01`). | Thêm kiểm tra ngay sau khi tìm phiếu: `if (loan.getStatus() != LoanStatus.BORROWED) { throw new ApiException(HttpStatus.CONFLICT, "Only BORROWED loans can be renewed"); }`. |
| 2 | `LoanService.renewLoan`: `if (usedDays + extraDays >= MEMBER_RENEWAL_DAY_QUOTA)` (dùng dấu `>=` thay vì `>`). | Chặn sai trường hợp tổng số ngày gia hạn **đúng bằng 10 ngày**, trái với quy tắc "tổng không vượt quá 10 ngày". Ví dụ trên `init.sql`: thành viên #3 (`Pham Bao Ngoc`) có phiếu `#9` đang `BORROWED` đã gia hạn `7` ngày; khi gia hạn phiếu `#10` thêm `3` ngày (`7 + 3 = 10`), mã lỗi trả `409` thay vì cho phép `200`. | Đổi điều kiện thành `if (usedDays + extraDays > MEMBER_RENEWAL_DAY_QUOTA)`. |
| 3 | `LoanService.renewLoan`: `log.setOldDueDate(loan.getDueDate());` (gọi sau dòng `loan.setDueDate(newDueDate);`). | Vì `loan.dueDate` đã bị ghi đè thành `newDueDate` trước đó nên mọi bản ghi trong bảng `renewal_logs` đều lưu `old_due_date` trùng với `new_due_date`, làm mất hạn trả cũ thật. Ví dụ trên `init.sql`: gia hạn phiếu `#5` (hạn cũ `2026-12-24`) thêm `3` ngày sẽ lưu `oldDueDate = 2026-12-27` và `newDueDate = 2026-12-27` (sai, đúng ra phải là `2026-12-24` → `2026-12-27`). | Truyền biến đã lưu trước khi cập nhật: `log.setOldDueDate(oldDueDate);`. |

---

## 6. Git, phạm vi sửa và build (mục 4.5)

```text
=== git log --oneline ===
7e578bb (HEAD -> main) refactor: modularize frontend components and improve WCAG 2.1 AA contrast
4531097 docs: document frontend/backend architecture and WCAG 2.1 AA refactor plan
9176253 (origin/main) docs: complete submission evidence and diff review
09c6267 style: add tabs for loans/report and inline date validation
8a106cf style: remove enum constants from return condition dropdown labels
8383a18 feat: add loan return, minor damage rule and member report (4.3)
516b3e2 feat: add loan renewal with late fine, history modal and renew modal (4.2)
e8ff39d feat: add loan renewal with late fine and history (4.2)
e1bcc17 style: polish UI controls, date format, banner and search debounce
31d7a02 feat: fix keyword search, add member filter and pickup (4.1)
73d7f88 docs: add agent conventions, spec and implementation plan
4d18f71 initial commit

=== git diff --stat 4d18f71 HEAD ===
 AGENTS.md                                          | 109 +++++
 .../com/booknest/controller/LoanController.java    |  30 +-
 .../com/booknest/controller/ReportController.java  |  25 ++
 .../java/com/booknest/dto/MemberReportRow.java     |  24 +
 .../booknest/exception/GlobalExceptionHandler.java |   7 +
 .../java/com/booknest/model/RenewalHistory.java    |  54 +++
 .../com/booknest/repository/LoanRepository.java    |   6 +
 .../repository/RenewalHistoryRepository.java       |   9 +
 .../java/com/booknest/service/LoanService.java     | 273 +++++++++++-
 booknest-library/frontend/index.html               |   5 +
 booknest-library/frontend/src/App.jsx              | 387 ++++++++++++----
 booknest-library/frontend/src/api/loansApi.js      |  42 +-
 .../frontend/src/components/CreateLoanForm.jsx     |  63 +++
 .../frontend/src/components/LoanTable.jsx          | 135 ++++++
 .../frontend/src/components/MemberReport.jsx       |  84 ++++
 .../frontend/src/components/RenewLoanModal.jsx     |  76 ++++
 .../src/components/RenewalHistoryModal.jsx         |  68 +++
 .../frontend/src/components/ReturnLoanModal.jsx    |  75 ++++
 .../frontend/src/components/ToastBanner.jsx        |  21 +
 booknest-library/frontend/src/styles.css           | 485 ++++++++++++++++++++-
 booknest-library/frontend/src/utils/loanHelpers.js |  75 ++++
 docs/plan.md                                       | 143 ++++++
 docs/spec.md                                       | 266 +++++++++++
 submission.md                                      | 280 ++++++++++--
 24 files changed, 2609 insertions(+), 133 deletions(-)

=== git status ===
On branch main
Your branch is ahead of 'origin/main' by 2 commits.
  (use "git push" to publish your local commits)

Changes not staged for commit:
	modified:   submission.md

no changes added to commit (use "git add" and/or "git commit -a")

=== npm run build (trong booknest-library/frontend/) ===
vite v5.4.21 building for production...
✓ 40 modules transformed.
dist/index.html                   0.80 kB │ gzip:  0.51 kB
dist/assets/index-wT5SnOBd.css    7.73 kB │ gzip:  2.35 kB
dist/assets/index-DGgZ4ALP.js   162.68 kB │ gzip: 51.77 kB
✓ built in 215ms
```

**Nhận xét phạm vi sửa:** Toàn bộ 24 tệp thay đổi chỉ nằm trong tài liệu quy ước/đặc tả/kế hoạch/phiếu nộp bài và phần Backend/Frontend cần thiết cho mục `4.1`, `4.2`, `4.3` (bao gồm bước tách module component Frontend & chuẩn hóa tương phản WCAG 2.1 AA, không chạm tới Backend). Không có tệp nào bị sửa ngoài phạm vi: `sample-agent.diff`, `booknest-library/database/init.sql` và `booknest-library/.env` giữ nguyên; không có `.env`, `node_modules/`, `backend/build/`, `backend/.gradle/` hay `frontend/dist/` được đưa vào Git.
