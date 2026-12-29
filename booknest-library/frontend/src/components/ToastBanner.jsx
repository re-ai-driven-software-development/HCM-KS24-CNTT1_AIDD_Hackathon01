export default function ToastBanner({ banner, onClose }) {
  if (!banner) return null;

  return (
    <div
      key={banner.id}
      className={`banner ${banner.type}`}
      role={banner.type === "err" ? "alert" : "status"}
    >
      <span>{banner.text}</span>
      <button
        type="button"
        className="banner-close"
        aria-label="Đóng thông báo"
        onClick={onClose}
      >
        ×
      </button>
    </div>
  );
}
