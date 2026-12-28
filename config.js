export const CONFIG = {
  // Tiêu đề hiển thị góc trên trái
  title: 'Dải Ngân Hà 3D',
  subtitle: 'Kéo để xoay · Cuộn để phóng to · Nhấn vào từng hành tinh để xem ảnh',

  // Đường dẫn file danh sách ảnh (chạy update-manifest.ps1 để tự tạo)
  manifestUrl: './photos/manifest.json',

  // Chế độ hiển thị mặc định: 'orb' (hành tinh pha lê giữ nguyên khuôn mặt) hoặc 'sphere' (quả cầu bọc ảnh)
  defaultPlanetMode: 'orb',

  // Cấu hình dải ngân hà
  galaxy: {
    starCount: 36000,
    bgStarCount: 4200,
    accentStarCount: 220,
    radius: 58,
    branches: 4,
    spin: 1.35,
    randomness: 0.42,
    randomnessPower: 2.6,
    insideColor: '#ffd7a8',
    midColor: '#a78bfa',
    outsideColor: '#38bdf8',
    rotationSpeed: 0.018,
  },

  // Cấu hình quỹ đạo hành tinh ảnh
  planets: {
    minOrbitRadius: 9.0,
    orbitStep: 3.3,
    baseRadius: 1.55,
    orbitSpeedScale: 0.22,
    maxInclinationDeg: 10,
    ringChance: 0.45,
  },

  // Lời chúc khi nhấn vào Mặt Trời ở tâm dải ngân hà
  sunWish: {
    tooltip: 'Mặt Trời · Nhấn để mở lời chúc',
    title: 'Gửi tới vì sao sáng nhất ✦',
    message:
      'Chúc em luôn rực rỡ, bình an và thật nhiều niềm vui mỗi ngày.\nMỗi khoảnh khắc của em đều là một hành tinh đáng nhớ trong dải ngân hà nhỏ này.',
    signature: '— Dành riêng cho em',
  },

  // Hiệu ứng phát sáng (bloom)
  bloom: {
    strength: 0.65,
    radius: 0.55,
    threshold: 0.42,
  },
};
