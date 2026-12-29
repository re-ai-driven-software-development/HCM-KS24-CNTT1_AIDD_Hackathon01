export const INITIAL_FORM = {
  memberId: "1",
  bookId: "1",
  borrowDate: "2026-12-24",
};

export const STATUS_LABELS = {
  RESERVED: "Đã đặt",
  BORROWED: "Đang mượn",
  RETURNED: "Đã trả",
  CANCELLED: "Đã huỷ",
};

export const ERROR_MESSAGES = {
  "Invalid status filter": "Trạng thái lọc không hợp lệ.",
  "memberId must be a positive integer": "Mã thành viên phải là số nguyên dương.",
  "Member not found": "Không tìm thấy thành viên.",
  "Book not found": "Không tìm thấy sách.",
  "Loan not found": "Không tìm thấy phiếu mượn.",
  "memberId is required": "Vui lòng chọn thành viên.",
  "bookId is required": "Vui lòng chọn sách.",
  "borrowDate cannot be in the past": "Ngày hẹn lấy không được ở trong quá khứ.",
  "A member holds at most 3 loans (RESERVED or BORROWED)":
    "Mỗi thành viên chỉ được giữ tối đa 3 phiếu (Đã đặt hoặc Đang mượn).",
  "Only RESERVED loans can be picked up": "Chỉ nhận được sách đối với phiếu đang ở trạng thái Đã đặt.",
  "Pickup is only allowed within 3 days from borrowDate":
    "Chỉ được nhận sách trong vòng 3 ngày kể từ ngày hẹn lấy (từ ngày hẹn đến hết ngày thứ 3).",
  "extraDays must be an integer between 1 and 7":
    "Số ngày gia hạn phải là số nguyên từ 1 đến 7.",
  "Only BORROWED loans can be renewed":
    "Chỉ gia hạn được phiếu đang ở trạng thái Đang mượn.",
  "Loans overdue by more than 5 days cannot be renewed":
    "Phiếu quá hạn trên 5 ngày không thể gia hạn.",
  "A loan can be renewed at most 2 times":
    "Mỗi phiếu chỉ được gia hạn tối đa 2 lần.",
  "Total renewed days across BORROWED loans cannot exceed 10 days":
    "Tổng số ngày gia hạn của các phiếu đang mượn vượt quá hạn mức 10 ngày.",
  "condition must be GOOD or MINOR_DAMAGE":
    "Tình trạng sách không hợp lệ (chỉ chấp nhận Bình thường hoặc Hỏng nhẹ).",
  "Only BORROWED loans can be returned":
    "Chỉ trả được sách đối với phiếu đang ở trạng thái Đang mượn.",
  "from date must not be after to date":
    "Ngày bắt đầu không được sau ngày kết thúc.",
  "Invalid JSON payload": "Dữ liệu gửi lên không đúng định dạng JSON.",
};

export function translateError(message) {
  if (!message) return "Đã xảy ra lỗi không xác định.";
  if (ERROR_MESSAGES[message]) return ERROR_MESSAGES[message];
  if (message.startsWith("Invalid parameter:")) {
    return "Tham số yêu cầu không hợp lệ.";
  }
  if (
    message.includes("must be a valid YYYY-MM-DD date") ||
    message.includes("not a valid calendar date")
  ) {
    return "Ngày không hợp lệ.";
  }
  return message;
}

export function formatDate(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return isoDate || "";
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function money(value) {
  return `${Number(value || 0).toLocaleString("vi-VN")} VND`;
}

export function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || "");
}
