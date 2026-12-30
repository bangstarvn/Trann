export const CONFIG = {
  // Đường dẫn file danh sách ảnh (chạy update-manifest.bat để tự tạo)
  manifestUrl: './photos/manifest.json',

  // Màn hình mở đầu 1 chạm (vừa tạo bất ngờ vừa kích hoạt nhạc nền trên điện thoại)
  intro: {
    eyebrow: '✦ DÀNH RIÊNG CHO EM ✦',
    title: 'Một Dải Ngân Hà Nhỏ',
    subtitle: 'Mỗi hành tinh là một khoảnh khắc đẹp mà anh muốn giữ lại',
    buttonText: 'Bước vào dải ngân hà',
  },

  // Dòng gợi ý mờ ở đáy màn hình
  hintText: '✦ chạm vào từng hành tinh, hoặc Mặt Trời ở giữa',

  // Nhạc nền: thả file nhạc vào cùng thư mục và đặt tên music.mp3 (nếu chưa có file, web tự phát giai điệu không gian nhẹ)
  music: {
    src: './music.mp3',
    volume: 0.45,
  },

  // Chế độ hiển thị mặc định: 'orb' (hành tinh pha lê giữ nguyên khuôn mặt) hoặc 'sphere' (quả cầu bọc ảnh)
  defaultPlanetMode: 'orb',

  // Cấu hình dải ngân hà (tự động giảm nhẹ trên điện thoại để chạy mượt)
  galaxy: {
    starCount: 64000,
    bgStarCount: 4200,
    accentStarCount: 260,
    radius: 72,
    thickness: 12.5,
    bulgeRadius: 22,
    bulgeHeight: 15,
    branches: 4,
    spin: 0.95,
    randomness: 1.05,
    randomnessPower: 1.85,
    insideColor: '#ffe1b5',
    midColor: '#c084fc',
    outsideColor: '#67e8f9',
    rotationSpeed: 0.03,
  },

  // Cấu hình quỹ đạo hành tinh ảnh
  planets: {
    minOrbitRadius: 10.5,
    maxOrbitRadius: 54,
    orbitStep: 3.3,
    baseRadius: 1.42,
    orbitSpeedScale: 0.22,
    maxInclinationDeg: 6.5,
    ringChance: 0.45,
  },

  // Lời chúc khi nhấn vào Mặt Trời ở tâm dải ngân hà (hiện dần kiểu gõ chữ)
  sunWish: {
    tooltip: 'Mặt Trời · Nhấn để mở lời chúc',
    title: 'Gửi tới vì sao sáng nhất ✦',
    message:
      'Chúc em luôn rực rỡ, bình an và thật nhiều niềm vui mỗi ngày.\nMỗi khoảnh khắc của em đều là một hành tinh đáng nhớ trong dải ngân hà nhỏ này.',
    signature: '— Dành riêng cho em',
    typeSpeedMs: 32,
  },

  // Hiệu ứng phát sáng (bloom)
  bloom: {
    strength: 0.65,
    radius: 0.55,
    threshold: 0.42,
  },
};
