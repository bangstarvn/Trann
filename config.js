export const CONFIG = {
  // Đường dẫn file danh sách ảnh (chạy update-manifest.bat để tự tạo)
  manifestUrl: './photos/manifest.json',

  // Màn hình mở đầu 1 chạm (vừa tạo bất ngờ vừa kích hoạt nhạc nền trên điện thoại)
  intro: {
    eyebrow: '✦ DÀNH CHO EM TRANN ✦',
    title: 'Một Dải Ngân Hà Nhỏ',
    subtitle: 'Mỗi hành tinh là một khoảnh khắc đẹp',
    buttonText: 'Bước vào dải ngân hà',
  },

  // Dòng gợi ý mờ ở đáy màn hình
  hintText: '✦ chạm vào từng hành tinh, và nơi sáng nhất',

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
    minOrbitRadius: 12.0,
    maxOrbitRadius: 55,
    orbitStep: 3.4,
    baseRadius: 1.82,
    orbitSpeedScale: 0.22,
    maxInclinationDeg: 6.5,
    ringChance: 0.45,
  },

  // Chân dung 3D kết tinh từ các ngôi sao (chạm Mặt Trời lần 1: hội tụ sao · chạm lần 2: mở lời chúc)
  portrait: {
    src: './portrait.jpg',
    worldSize: 22.5,
    depth: 3.2,
    hintText: '✦ kéo nhẹ để xoay khối 3D · chạm vào chòm sao lần nữa để mở',
    tooltip: 'Chạm lần nữa để mở lời chúc ✦',
  },

  // Lời chúc khi nhấn vào Mặt Trời ở tâm dải ngân hà (hiện dần kiểu gõ chữ)
  sunWish: {
    tooltip: 'Mặt Trời · Nơi ẩn chứa một lời chúc',
    title: 'Gửi tới vì sao sáng nhất 💝',
    message:
      'Chúc em một năm luôn rực rỡ, bình an và thật nhiều niềm vui.\nMỗi khoảnh khắc của em đều là một hành tinh đáng nhớ trong dải ngân hà nhỏ này.\n',
    secretHex: '44 6f 6e 67 20 6e 61 79 20 62 69 20 78 6f 61 20 72 6f 69 20 5e 5e',
    signature: '- ❤️ Trann',
    typeSpeedMs: 32,
  },

  // Hiệu ứng phát sáng (bloom)
  bloom: {
    strength: 0.65,
    radius: 0.55,
    threshold: 0.42,
  },
};
