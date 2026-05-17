if (typeof gsap === "undefined") {
  console.error("GSAP not loaded.");
}

const carousel = document.getElementById("featuredCarousel");
const playBtn = document.getElementById("playBtn");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const heroScene = document.querySelector(".hero-scene");
const heroBackground = document.querySelector(".hero-background");
const locationLabel = document.querySelector(".location-label");
const heroTitle = document.querySelector(".hero-title");
const heroDesc = document.querySelector(".hero-description");
const counter = document.querySelector(".carousel-counter");

let isAnimating = false;
let autoPlayRunning = false;
let autoPlayCount = 0;
let currentLang = "vi";
let lastActivatedCard = null;

// ==================== HELPERS ====================

function totalCards() {
  return carousel.querySelectorAll(".destination-card").length;
}

function updateCounter(n) {
  if (counter) counter.textContent = String(n).padStart(2, "0");
}

function formatTitle(title) {
  const idx = title.indexOf(" ");
  if (idx === -1) return title;
  return title.slice(0, idx) + "<br>" + title.slice(idx + 1);
}

function updateHeroContent(card) {
  lastActivatedCard = card;
  if (heroBackground) {
    heroBackground.style.backgroundImage = `url('${card.dataset.image}')`;
  }
  if (locationLabel) locationLabel.textContent = card.dataset.location || "";
  if (heroTitle) heroTitle.innerHTML = formatTitle(card.dataset.title || "");
  if (heroDesc) heroDesc.textContent = card.dataset.description || "";
}

function animateHeroContent() {
  const els = [
    locationLabel,
    heroTitle,
    heroDesc,
    document.querySelector(".button-group"),
  ].filter(Boolean);
  gsap.killTweensOf(els);
  gsap.fromTo(
    els,
    { opacity: 0, y: 22 },
    { opacity: 1, y: 0, duration: 0.55, stagger: 0.1, ease: "power3.out" },
  );
}

// ==================== CORE ANIMATION ====================

function activateCard(card, onComplete) {
  if (isAnimating) return;
  isAnimating = true;

  // .hero has position:relative + overflow:hidden — card absolute inside it
  // so the zoom is clipped to the hero frame and never covers sections below
  const heroSection = document.querySelector(".hero");
  const rect = card.getBoundingClientRect();

  // ── Card slide setup ──────────────────────────────────────────────────────
  const allCards = [...carousel.querySelectorAll(".destination-card")];
  const movingCards = allCards.slice(allCards.indexOf(card) + 1);

  // Record positions while card is still in flex flow
  const beforeX = movingCards.map((c) => c.getBoundingClientRect().left);

  // Convert viewport coords → hero-relative coords for absolute positioning
  const hRect = heroSection.getBoundingClientRect();
  Object.assign(card.style, {
    position: "absolute",
    top: (rect.top - hRect.top) + "px",
    left: (rect.left - hRect.left) + "px",
    width: rect.width + "px",
    height: rect.height + "px",
    margin: "0",
    zIndex: "5",
    borderRadius: "14px",
    transition: "none",
    transform: "none",
  });

  // getBoundingClientRect() forces sync reflow → new positions after card left flex
  const shifts = movingCards.map(
    (c, i) => beforeX[i] - c.getBoundingClientRect().left,
  );

  // Freeze cards at old visual positions before the browser paints
  movingCards.forEach((c, i) => gsap.set(c, { x: shifts[i] }));

  heroSection.appendChild(card);

  // ── Clear slide: each card slides left in sequence, sharp deceleration ────
  movingCards.forEach((c, i) => {
    gsap.to(c, {
      x: 0,
      duration: 0.52,
      ease: "power3.out",
      delay: i * 0.07,
      onComplete:
        i === movingCards.length - 1
          ? () =>
              movingCards.forEach((mc) =>
                gsap.set(mc, { clearProps: "transform" }),
              )
          : undefined,
    });
  });

  // ── Hero-scene zoom-out (background + text as true single layer) ──────────
  const textEls = [
    locationLabel,
    heroTitle,
    heroDesc,
    document.querySelector(".button-group"),
  ].filter(Boolean);

  gsap.killTweensOf(heroScene);
  gsap.to(heroScene, {
    duration: 0.55,
    scale: 1.18,
    opacity: 0,
    ease: "power2.in",
  });

  // ── Card zooms to fill hero section exactly (clipped by overflow:hidden) ──
  gsap.to(card, {
    duration: 0.85,
    top: 0,
    left: 0,
    width: heroSection.offsetWidth,
    height: heroSection.offsetHeight,
    borderRadius: 0,
    ease: "power2.out",
    onComplete() {
      // Update background image + text content while scene is invisible
      updateHeroContent(card);
      gsap.killTweensOf(heroScene);

      // Prep: hide individual text so they don't flash when scene fades in
      gsap.set(textEls, { opacity: 0 });
      // Snap scene back (background now shows new image; text still opacity 0)
      gsap.set(heroScene, { scale: 1, opacity: 1 });
      gsap.set(card, { opacity: 0 });

      requestAnimationFrame(() => {
        Object.assign(card.style, {
          position: "",
          top: "",
          left: "",
          width: "",
          height: "",
          margin: "",
          zIndex: "",
          borderRadius: "",
          transition: "",
          transform: "",
          opacity: "",
        });
        carousel.appendChild(card);
        // Stagger text into view
        animateHeroContent();
        isAnimating = false;
        if (onComplete) onComplete();
      });
    },
  });
}

// ==================== AUTO-PLAY ====================

function stopAutoPlay() {
  autoPlayRunning = false;
  if (playBtn) {
    playBtn.innerHTML = '<i class="fas fa-play"></i>';
    playBtn.classList.remove("playing");
    playBtn.disabled = false;
  }
}

function runNextCard() {
  if (!autoPlayRunning) return;
  const firstCard = carousel.querySelector(".destination-card");
  if (!firstCard || autoPlayCount >= totalCards()) {
    stopAutoPlay();
    return;
  }
  autoPlayCount++;
  updateCounter(autoPlayCount);
  activateCard(firstCard, () => {
    if (autoPlayRunning) setTimeout(runNextCard, 2000);
  });
}

function startAutoPlay() {
  autoPlayRunning = true;
  autoPlayCount = 0;
  if (playBtn) {
    playBtn.innerHTML = '<i class="fas fa-pause"></i>';
    playBtn.classList.add("playing");
  }
  runNextCard();
}

if (playBtn) {
  playBtn.addEventListener("click", () => {
    if (isAnimating && !autoPlayRunning) return;
    autoPlayRunning ? stopAutoPlay() : startAutoPlay();
  });
}

// ==================== DRAG TO SCROLL ====================

let isDragging = false;
let dragStartX = 0;
let scrollStart = 0;
let hasDragged = false;

carousel.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || isAnimating || autoPlayRunning) return;
  isDragging = true;
  hasDragged = false;
  dragStartX = e.pageX;
  scrollStart = carousel.scrollLeft;
  carousel.classList.add("is-dragging");
});

window.addEventListener("mousemove", (e) => {
  if (!isDragging) return;
  const dx = e.pageX - dragStartX;
  if (Math.abs(dx) > 4) hasDragged = true;
  carousel.scrollLeft = scrollStart - dx;
});

window.addEventListener("mouseup", () => {
  if (!isDragging) return;
  isDragging = false;
  carousel.classList.remove("is-dragging");
});

// ==================== CARD CLICK ====================

carousel.addEventListener("click", (e) => {
  if (isAnimating || autoPlayRunning || hasDragged) {
    hasDragged = false;
    return;
  }
  const card = e.target.closest(".destination-card");
  if (!card) return;
  const cards = [...carousel.querySelectorAll(".destination-card")];
  updateCounter(cards.indexOf(card) + 1);
  activateCard(card, null);
});

// ==================== PREV / NEXT ====================

if (nextBtn) {
  nextBtn.addEventListener("click", () => {
    if (isAnimating || autoPlayRunning) return;
    const firstCard = carousel.querySelector(".destination-card");
    if (!firstCard) return;
    const cards = [...carousel.querySelectorAll(".destination-card")];
    updateCounter((cards.indexOf(firstCard) % totalCards()) + 1);
    activateCard(firstCard, null);
  });
}

if (prevBtn) {
  prevBtn.addEventListener("click", () => {
    if (isAnimating || autoPlayRunning) return;
    const cards = [...carousel.querySelectorAll(".destination-card")];
    if (cards.length < 2) return;
    carousel.insertBefore(cards[cards.length - 1], cards[0]);
    updateCounter(1);
  });
}

// ==================== KEYBOARD ====================

document.addEventListener("keydown", (e) => {
  if (e.key === " ") {
    e.preventDefault();
    playBtn?.click();
  }
  if (e.key === "ArrowRight") nextBtn?.click();
  if (e.key === "ArrowLeft") prevBtn?.click();
});

// ==================== LANGUAGE SWITCH ====================

const LANG = {
  vi: {
    logoText: "HƯƠNG VỊ VIỆT",
    navLinks: [
      "TRANG CHỦ",
      "BẢN ĐỒ VỊ GIÁC",
      "TRÒ CHƠI",
      "CỘNG ĐỒNG",
      "TRỢ LÝ ẢO",
      "CONTACTS",
    ],
    heroLabel: "MÓN NGON VIỆT NAM",
    heroTitle: "VIỆT NAM<br />NƠI ẨM THỰC LÊN TIẾNG",
    heroDesc:
      "Hành trình xuyên qua chiều dài đất nước, nơi mỗi hương vị đều kể một câu chuyện văn hóa, mỗi món ăn là một di sản tâm hồn. Tất cả hội tụ tại đây, nơi ẩm thực thực sự lên tiếng. Hãy để vị giác dẫn lối bạn khám phá bản sắc Việt chân thực nhất.",
    discoverBtn: "KHÁM PHÁ NGAY",
    // Journey
    journeyBadge: "HÀNH TRÌNH VỊ GIÁC",
    journeyTitle: 'KHÁM PHÁ ẨM THỰC<br><span class="title-accent">3 MIỀN VIỆT NAM</span>',
    journeyDesc: "Từ núi rừng Tây Bắc hùng vĩ đến đồng bằng sông Cửu Long trù phú, mỗi vùng đất Việt Nam mang một bản sắc ẩm thực riêng biệt và độc đáo. Hãy cùng khám phá hành trình vị giác xuyên suốt chiều dài đất nước.",
    statLabels: ["Tỉnh Thành", "Món Đặc Sản", "Dân Tộc", "Di Sản UNESCO"],
    rncTitles: ["MIỀN BẮC", "MIỀN TRUNG", "MIỀN NAM"],
    rncSubs: ["Hà Nội · Hải Phòng · Lào Cai", "Huế · Đà Nẵng · Hội An", "Sài Gòn · Cần Thơ · Cà Mau"],
    // Regions
    northTag: "01 · MIỀN BẮC",
    northTitle: "TINH HOA ẨM THỰC<br><em>BẮC BỘ</em>",
    northDesc: "Thanh tao, tinh tế — nước dùng trong veo, gia vị cân bằng nhẹ nhàng, phản ánh bản sắc văn hoá Kinh kỳ ngàn năm văn hiến. Mỗi bát phở, mỗi đĩa bún chả đều là cả một nghệ thuật.",
    centralTag: "02 · MIỀN TRUNG",
    centralTitle: "DI SẢN VỊ GIÁC<br><em>MIỀN TRUNG</em>",
    centralDesc: "Đậm đà, sắc nét và tinh tế — nơi ẩm thực cung đình Huế cổ kính gặp gỡ phố cổ Hội An thơ mộng và biển cả Đà Nẵng phóng khoáng.",
    southTag: "03 · MIỀN NAM",
    southTitle: "PHÓNG KHOÁNG VỊ<br><em>NAM BỘ</em>",
    southDesc: "Ngọt ngào, đa sắc và phong phú — đất trời phương Nam ban tặng nguyên liệu tươi ngon quanh năm, tạo nên ẩm thực chan chứa sức sống của vùng sông nước.",
    // Provinces
    provTag: "ĐẶC SẢN TỈNH THÀNH",
    provTitle: "MỖI TỈNH MỘT VỊ RIÊNG",
    provDesc: "Từ Hà Giang đến Cà Mau, mỗi tỉnh thành Việt Nam đều tự hào với những món ăn chỉ nơi đó mới có được.",
    badgeNorth: "Miền Bắc",
    badgeCentral: "Miền Trung",
    badgeSouth: "Miền Nam",
    // Footer
    footerTagline: "Nơi ẩm thực Việt Nam thực sự lên tiếng",
  },
  en: {
    logoText: "VIETNAMESE FLAVOURS",
    navLinks: [
      "HOME",
      "FLAVOR MAP",
      "GAMES",
      "COMMUNITY",
      "AI ASSISTANT",
      "CONTACTS",
    ],
    heroLabel: "VIETNAMESE CUISINE",
    heroTitle: "VIETNAM<br />WHERE CUISINE SPEAKS",
    heroDesc:
      "A journey across the length of the country, where every flavour tells a cultural story and every dish is a soulful heritage. All gathered here, where cuisine truly speaks. Let your taste buds lead you to discover the most authentic Vietnamese identity.",
    discoverBtn: "DISCOVER NOW",
    // Journey
    journeyBadge: "CULINARY JOURNEY",
    journeyTitle: 'EXPLORE THE CUISINE OF<br><span class="title-accent">3 REGIONS OF VIETNAM</span>',
    journeyDesc: "From the majestic mountains of the Northwest to the lush Mekong Delta, each region of Vietnam carries its own distinct culinary identity. Join us on a taste journey across the length of this beautiful country.",
    statLabels: ["Provinces", "Specialties", "Ethnicities", "UNESCO Heritage"],
    rncTitles: ["NORTH", "CENTRAL", "SOUTH"],
    rncSubs: ["Hanoi · Hai Phong · Lao Cai", "Hue · Da Nang · Hoi An", "Saigon · Can Tho · Ca Mau"],
    // Regions
    northTag: "01 · NORTH",
    northTitle: "CULINARY ESSENCE OF<br><em>THE NORTH</em>",
    northDesc: "Refined and elegant — crystal-clear broths, delicately balanced spices that reflect a thousand years of Hanoi's imperial culture. Every bowl of pho, every plate of bun cha is a work of art.",
    centralTag: "02 · CENTRAL",
    centralTitle: "CULINARY HERITAGE OF<br><em>CENTRAL VIETNAM</em>",
    centralDesc: "Bold, sharp and refined — where ancient Hue royal cuisine meets the romantic old town of Hoi An and the open-hearted coast of Da Nang.",
    southTag: "03 · SOUTH",
    southTitle: "FREE-SPIRITED FLAVOURS OF<br><em>THE SOUTH</em>",
    southDesc: "Sweet, vibrant and abundant — the southern land bestows fresh ingredients year-round, creating a cuisine brimming with the vitality of the river delta.",
    // Provinces
    provTag: "PROVINCIAL SPECIALTIES",
    provTitle: "EVERY PROVINCE, A UNIQUE FLAVOUR",
    provDesc: "From Ha Giang to Ca Mau, every province in Vietnam takes pride in dishes that can only be found there.",
    badgeNorth: "North",
    badgeCentral: "Central",
    badgeSouth: "South",
    // Footer
    footerTagline: "Where Vietnamese cuisine truly speaks",
  },
};

const CARD_EN = [
  {
    location: "NORTHERN CUISINE · VIETNAM",
    title: "BANH DA CUA HAI PHONG",
    description:
      "Red rice noodles in a rich crab roe broth, topped with sizzling cha la lot, fresh shrimp and golden fried shallots — a bold, heartfelt flavour of the coastal North.",
    cardLocation: "NORTHERN CUISINE · VIETNAM",
    cardH3: "BANH DA CUA",
    cardP: "HAI PHONG",
  },
  {
    location: "NORTHERN CUISINE · VIETNAM",
    title: "PHO HA NOI",
    description:
      "Vietnam's soul dish — crystal-clear bone broth simmered with aromatic spices, silky noodles, thinly-sliced beef and fragrant spring onions. A timeless icon of Hanoi.",
    cardLocation: "NORTHERN CUISINE · VIETNAM",
    cardH3: "PHO HA NOI",
    cardP: "HA NOI",
  },
  {
    location: "CENTRAL - SOUTHERN CUISINE · VIETNAM",
    title: "BANH XEO",
    description:
      "A sizzling crispy rice crepe filled with shrimp, pork and bean sprouts. Wrapped in rice paper with fresh herbs and dipped in sweet fish sauce — irresistibly fun to eat.",
    cardLocation: "CENTRAL - SOUTHERN CUISINE · VIETNAM",
    cardH3: "BANH XEO",
    cardP: "CENTRAL - SOUTHERN",
  },
  {
    location: "CENTRAL CUISINE · VIETNAM",
    title: "BANH BEO",
    description:
      "Delicate white rice flour cups topped with dried shrimp and crispy pork skin, drizzled with spicy fish sauce — the refined elegance of Hue royal cuisine in every tiny bite.",
    cardLocation: "CENTRAL CUISINE · VIETNAM",
    cardH3: "BANH BEO",
    cardP: "THUA THIEN HUE",
  },
  {
    location: "NORTHERN CUISINE · VIETNAM",
    title: "BUN CHA HA NOI",
    description:
      "Charcoal-grilled pork patties and belly served with rice vermicelli, tangy fish sauce and pickled green papaya — a legendary Hanoi street classic loved the world over.",
    cardLocation: "NORTHERN CUISINE · VIETNAM",
    cardH3: "BUN CHA",
    cardP: "HA NOI",
  },
  {
    location: "CENTRAL CUISINE · VIETNAM",
    title: "MI QUANG",
    description:
      "Thick turmeric-yellow noodles with tender pork, crispy rice crackers and fresh herbs. The signature thick, flavour-packed broth is the very soul of this Quang Nam treasure.",
    cardLocation: "CENTRAL CUISINE · VIETNAM",
    cardH3: "MI QUANG",
    cardP: "QUANG NAM",
  },
  {
    location: "SOUTHERN CUISINE · VIETNAM",
    title: "HU TIEU NAM VANG",
    description:
      "A light, sweet pork-and-dried-shrimp broth with silky noodles, minced pork, fresh shrimp and golden fried shallots — comforting and iconic on Southern Vietnamese streets.",
    cardLocation: "SOUTHERN CUISINE · VIETNAM",
    cardH3: "HU TIEU",
    cardP: "NAM VANG",
  },
  {
    location: "CENTRAL CUISINE · VIETNAM",
    title: "NEM CHUA",
    description:
      "Fermented pork wrapped in banana leaf — tangy, savoury and lightly spicy. Nem Chua Thanh Hoa is a proud testament to the creativity of Vietnamese fermentation craftsmanship.",
    cardLocation: "CENTRAL CUISINE · VIETNAM",
    cardH3: "NEM CHUA",
    cardP: "THANH HOA",
  },
  {
    location: "SOUTHERN CUISINE · VIETNAM",
    title: "COM TAM",
    description:
      "Fluffy broken rice paired with honey-grilled pork ribs, silky egg cake and chewy pork skin. Finished with sweet-spicy fish sauce and shimmering scallion oil — Saigon on a plate.",
    cardLocation: "SOUTHERN CUISINE · VIETNAM",
    cardH3: "COM TAM",
    cardP: "SAI GON",
  },
  {
    location: "CENTRAL CUISINE · VIETNAM",
    title: "CAO LAU",
    description:
      "Chewy yellow noodles from Cham-era ash-water, served with braised pork, crispy croutons and Tra Que herbs. A dish inseparable from the ancient wells and soul of Hoi An.",
    cardLocation: "CENTRAL CUISINE · VIETNAM",
    cardH3: "CAO LAU",
    cardP: "QUANG NAM",
  },
];

const REGION_DISHES = {
  northGrid: {
    vi: [
      { h3: "PHỞ BÒ HÀ NỘI", p: "Nước dùng trong veo ninh từ xương bò, bánh phở mềm mại và thịt bò tươi thái mỏng — biểu tượng ẩm thực Hà Thành.", tag: "Súp · Bún Phở" },
      { h3: "BÚN CHẢ HÀ NỘI", p: "Thịt nướng than hoa thơm lừng, nước mắm chua ngọt hài hoà và bún rối tơi xốp — đặc sản vỉa hè kinh điển.", tag: "Nướng · Bún" },
      { h3: "BÁNH ĐA CUA HẢI PHÒNG", p: "Sợi bánh đa đỏ dẻo dai, nước dùng gạch cua đồng béo ngậy và chả lá lốt thơm nức — hương vị biển miền Bắc.", tag: "Bún Phở · Hải Sản" },
      { h3: "NEM CHUA THANH HÓA", p: "Thịt heo lên men chua tự nhiên, gói lá chuối xanh mướt — nghệ thuật chế biến truyền thống đặc sắc của người Bắc Trung Bộ.", tag: "Lên Men · Đặc Sản" },
      { h3: "CHẢ CÁ LÃ VỌNG", p: "Cá lăng tươi ướp nghệ nướng chảo mỡ sôi ngay trên bàn, ăn kèm bún, thì là thơm và mắm tôm nồng đượm đặc trưng.", tag: "Chiên Nướng · Cá" },
      { h3: "XÔI XÉO", p: "Xôi nếp vàng ươm từ bột nghệ, phủ đậu xanh tán nhuyễn mịn và hành phi vàng giòn — món sáng quen thuộc của Hà Nội.", tag: "Xôi · Ăn Sáng" },
    ],
    en: [
      { h3: "PHO BO HA NOI", p: "Crystal-clear beef bone broth with silky rice noodles and thinly-sliced fresh beef — the iconic symbol of Hanoi cuisine.", tag: "Soup · Noodles" },
      { h3: "BUN CHA HA NOI", p: "Charcoal-grilled pork served with rice vermicelli and tangy fish sauce — a legendary Hanoi street classic loved the world over.", tag: "Grilled · Noodles" },
      { h3: "BANH DA CUA HAI PHONG", p: "Thick red noodles in a rich crab roe broth with crispy beef patties and golden shallots — bold flavours of the coastal North.", tag: "Noodles · Seafood" },
      { h3: "NEM CHUA THANH HOA", p: "Naturally fermented pork wrapped in banana leaves — a traditional craft showcasing the culinary ingenuity of North-Central Vietnam.", tag: "Fermented · Specialty" },
      { h3: "CHA CA LA VONG", p: "Fresh turmeric-marinated fish sizzled tableside with dill and shrimp paste, served alongside vermicelli — a Hanoi icon.", tag: "Pan-fried · Fish" },
      { h3: "XOI XEO", p: "Turmeric-yellow sticky rice topped with smooth mung bean paste and crispy golden shallots — a beloved Hanoi breakfast staple.", tag: "Sticky Rice · Breakfast" },
    ],
  },
  centralGrid: {
    vi: [
      { h3: "BÚN BÒ HUẾ", p: "Nước dùng sả cay nồng đặc trưng, thịt bò bắp và giò heo mềm tan — vị cay ấm áp đặc trưng của cố đô Huế.", tag: "Bún · Cay Nồng" },
      { h3: "BÁNH BÈO HUẾ", p: "Chén bánh bột gạo trắng ngần, tôm chấy hồng và da heo giòn rụm, rưới nước mắm cay — tinh hoa ẩm thực cung đình.", tag: "Bánh · Cung Đình" },
      { h3: "MÌ QUẢNG", p: "Sợi mì vàng óng dai mềm, nước lèo xâm xấp đậm đà, lạc rang bùi và bánh tráng giòn — hồn cốt xứ Quảng.", tag: "Mì · Đặc Sản" },
      { h3: "CAO LẦU HỘI AN", p: "Sợi mì tro Cù Lao Chàm sần sật, thịt xíu đậm đà và tóp mỡ giòn — bản sắc ẩm thực độc bản của phố cổ.", tag: "Mì · Di Sản" },
      { h3: "BÁNH XÈO", p: "Vỏ bánh nghệ giòn rụm vàng óng, nhân tôm thịt phong phú, cuộn rau sống chấm nước mắm chua ngọt hấp dẫn.", tag: "Chiên · Cuốn" },
      { h3: "BÁNH MÌ HỘI AN", p: "Vỏ bánh giòn tan thơm lừng, nhân pate béo ngậy, chả lụa, rau thơm và tương ớt — huyền thoại đường phố thế giới.", tag: "Bánh Mì · Đường Phố" },
    ],
    en: [
      { h3: "BUN BO HUE", p: "Fiery lemongrass-spiced broth with tender beef shank and pork knuckle — the bold, warming signature of the ancient Hue capital.", tag: "Noodles · Spicy" },
      { h3: "BANH BEO HUE", p: "Delicate white rice flour cups topped with dried shrimp and crispy pork skin, drizzled with spicy fish sauce — royal court cuisine.", tag: "Cake · Royal" },
      { h3: "MI QUANG", p: "Turmeric-yellow noodles with a shallow, flavour-packed broth, roasted peanuts and crispy rice crackers — the soul of Quang Nam.", tag: "Noodles · Specialty" },
      { h3: "CAO LAU HOI AN", p: "Chewy ash-water noodles with braised pork and crispy croutons — a dish inseparable from the ancient wells and soul of Hoi An.", tag: "Noodles · Heritage" },
      { h3: "BANH XEO", p: "A sizzling crispy turmeric crepe filled with shrimp and pork, rolled with fresh greens and dipped in sweet fish sauce.", tag: "Fried · Rolled" },
      { h3: "BANH MI HOI AN", p: "A crispy baguette filled with rich pate, pork sausage, fresh herbs and chilli sauce — a world-famous street food legend.", tag: "Bread · Street Food" },
    ],
  },
  southGrid: {
    vi: [
      { h3: "CƠM TẤM SÀI GÒN", p: "Gạo tấm tơi xốp, sườn nướng mật ong thơm nức, chả trứng mịn và nước mắm kẹo ngọt cay — linh hồn bữa sáng Sài Gòn.", tag: "Cơm · Nướng" },
      { h3: "HỦ TIẾU NAM VANG", p: "Nước dùng xương heo thanh ngọt trong vắt, sợi dai mềm, tôm cá phong phú và hành phi vàng thơm giòn.", tag: "Hủ Tiếu · Nam Vang" },
      { h3: "BÁNH KHỌT VŨNG TÀU", p: "Bánh bột gạo chiên giòn hình tròn nhỏ xinh, nhân tôm tươi và đậu xanh, ăn kèm rau sống và nước chấm thanh mát.", tag: "Chiên · Hải Sản" },
      { h3: "LẨU MẮM MIỀN TÂY", p: "Nồi lẩu bốc hơi nghi ngút với nước lèo mắm cá đồng đậm đà, rau đồng xanh mướt và cá tươi sông nước Cửu Long.", tag: "Lẩu · Đặc Sản" },
      { h3: "BÚN MẮM CẦN THƠ", p: "Nước lèo mắm cá linh sánh đậm vị, bún tươi trắng mịn, tôm cá đồng và rau muống giòn — tinh tuý sông nước miền Tây.", tag: "Bún · Mắm Cá" },
      { h3: "BÁNH CỐNG SÓC TRĂNG", p: "Vỏ bánh giòn tan chiên ngập dầu vàng ruộm, nhân đậu xanh, thịt heo và tôm tươi — đặc sản văn hoá Khmer Nam Bộ.", tag: "Chiên · Khmer" },
    ],
    en: [
      { h3: "COM TAM SAI GON", p: "Fluffy broken rice with honey-grilled pork ribs, silky egg cake and sweet-spicy fish sauce — the very soul of a Saigon morning.", tag: "Rice · Grilled" },
      { h3: "HU TIEU NAM VANG", p: "Light, sweet pork bone broth with silky noodles, fresh shrimp and golden fried shallots — an iconic comfort food of Southern Vietnam.", tag: "Noodles · Nam Vang" },
      { h3: "BANH KHOT VUNG TAU", p: "Mini crispy rice flour cups with fresh shrimp and mung bean, served with fresh greens and a light dipping sauce.", tag: "Fried · Seafood" },
      { h3: "LAU MAM MIEN TAY", p: "A bubbling hot pot of rich fermented fish broth with river fish and fresh Mekong Delta greens — bold, soulful flavours.", tag: "Hot Pot · Specialty" },
      { h3: "BUN MAM CAN THO", p: "Rich fermented fish broth with fresh white noodles, river fish and crispy water spinach — the essence of the Mekong waterways.", tag: "Noodles · Fish Sauce" },
      { h3: "BANH CONG SOC TRANG", p: "Deep-fried rice flour cups with mung bean, pork and fresh shrimp — a beloved Khmer-influenced specialty of Southern Vietnam.", tag: "Fried · Khmer" },
    ],
  },
};

// Cache original VI card data from DOM on load
let CARD_VI = null;
function cacheCardVI() {
  CARD_VI = [...carousel.querySelectorAll(".destination-card")].map((card) => ({
    location: card.dataset.location,
    title: card.dataset.title,
    description: card.dataset.description,
    cardLocation:
      card.querySelector(".card-location")?.textContent.trim() || "",
    cardH3: card.querySelector(".card-content h3")?.textContent.trim() || "",
    cardP: card.querySelector(".card-content p")?.textContent.trim() || "",
  }));
}

function applyLang(lang) {
  currentLang = lang;
  const t = LANG[lang];

  // Logo text
  const logoSpan = document.querySelector(".navbar-logo span");
  if (logoSpan) logoSpan.textContent = t.logoText;

  // Nav links
  document.querySelectorAll(".navbar-menu .nav-link").forEach((el, i) => {
    if (t.navLinks[i] !== undefined) el.textContent = t.navLinks[i];
  });

  // Hero static text
  if (locationLabel) locationLabel.textContent = t.heroLabel;
  if (heroTitle) heroTitle.innerHTML = t.heroTitle;
  if (heroDesc) heroDesc.textContent = t.heroDesc;
  const discoverBtn = document.querySelector(".discover-btn");
  if (discoverBtn)
    discoverBtn.innerHTML = `<i class="fas fa-compass"></i> ${t.discoverBtn}`;

  // All carousel cards — update data attrs + visible labels
  const cardEls = [...carousel.querySelectorAll(".destination-card")];
  const dataSet = lang === "en" ? CARD_EN : CARD_VI;
  cardEls.forEach((card, i) => {
    const d = dataSet[i];
    if (!d) return;
    card.dataset.location = d.location;
    card.dataset.title = d.title;
    card.dataset.description = d.description;
    const locEl = card.querySelector(".card-location");
    const h3El = card.querySelector(".card-content h3");
    const pEl = card.querySelector(".card-content p");
    if (locEl) locEl.textContent = d.cardLocation;
    if (h3El) h3El.textContent = d.cardH3;
    if (pEl) pEl.textContent = d.cardP;
  });

  // If a card was already activated, re-render hero in new lang
  if (lastActivatedCard) updateHeroContent(lastActivatedCard);

  // ── Journey section ──────────────────────────────────────────────────────
  const journeyBadgeEl = document.querySelector("#journey .journey-badge");
  if (journeyBadgeEl) journeyBadgeEl.innerHTML = t.journeyBadge;
  const journeyTitleEl = document.querySelector("#journey .journey-title");
  if (journeyTitleEl) journeyTitleEl.innerHTML = t.journeyTitle;
  const journeyDescEl = document.querySelector("#journey .journey-desc");
  if (journeyDescEl) journeyDescEl.textContent = t.journeyDesc;
  document.querySelectorAll("#journey .stat-label").forEach((el, i) => {
    if (t.statLabels[i]) el.textContent = t.statLabels[i];
  });
  document.querySelectorAll("#journey .rnc-title").forEach((el, i) => {
    if (t.rncTitles[i]) el.textContent = t.rncTitles[i];
  });
  document.querySelectorAll("#journey .rnc-sub").forEach((el, i) => {
    if (t.rncSubs[i]) el.textContent = t.rncSubs[i];
  });

  // ── Region sections ──────────────────────────────────────────────────────
  const regions = [
    { id: "north-section",   gridId: "northGrid",   tagKey: "northTag",   titleKey: "northTitle",   descKey: "northDesc" },
    { id: "central-section", gridId: "centralGrid", tagKey: "centralTag", titleKey: "centralTitle", descKey: "centralDesc" },
    { id: "south-section",   gridId: "southGrid",   tagKey: "southTag",   titleKey: "southTitle",   descKey: "southDesc" },
  ];
  regions.forEach(({ id, gridId, tagKey, titleKey, descKey }) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    const tagEl = sec.querySelector(".rg-tag");
    if (tagEl) tagEl.textContent = t[tagKey];
    const titleEl = sec.querySelector(".rg-title");
    if (titleEl) titleEl.innerHTML = t[titleKey];
    const descEl = sec.querySelector(".rg-desc");
    if (descEl) descEl.textContent = t[descKey];

    const dishData = REGION_DISHES[gridId]?.[lang];
    if (dishData) {
      document.querySelectorAll(`#${gridId} .dish-card`).forEach((card, i) => {
        const d = dishData[i];
        if (!d) return;
        const h3 = card.querySelector("h3");
        const p = card.querySelector("p");
        const tag = card.querySelector(".dish-tag");
        if (h3) h3.textContent = d.h3;
        if (p) p.textContent = d.p;
        if (tag) tag.textContent = d.tag;
      });
    }
  });

  // ── Provinces section ────────────────────────────────────────────────────
  const provTagEl = document.querySelector(".section-tag-sm");
  if (provTagEl) provTagEl.textContent = t.provTag;
  const provTitleEl = document.querySelector(".prov-title");
  if (provTitleEl) provTitleEl.textContent = t.provTitle;
  const provDescEl = document.querySelector(".prov-desc");
  if (provDescEl) provDescEl.textContent = t.provDesc;
  document.querySelectorAll(".north-badge").forEach((el) => { el.textContent = t.badgeNorth; });
  document.querySelectorAll(".central-badge").forEach((el) => { el.textContent = t.badgeCentral; });
  document.querySelectorAll(".south-badge").forEach((el) => { el.textContent = t.badgeSouth; });

  // ── Footer ───────────────────────────────────────────────────────────────
  const footerTaglineEl = document.querySelector(".footer-tagline");
  if (footerTaglineEl) footerTaglineEl.textContent = t.footerTagline;

  // Update toggle UI
  const toggle = document.getElementById("langToggle");
  if (toggle) toggle.classList.toggle("is-en", lang === "en");
}

// Toggle click
document.getElementById("langToggle")?.addEventListener("click", () => {
  applyLang(currentLang === "vi" ? "en" : "vi");
});

// Init: cache VI data then ready
cacheCardVI();

// ==================== SCROLL ANIMATIONS ====================

const scrollObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        scrollObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.15, rootMargin: "0px 0px -50px 0px" },
);

document
  .querySelectorAll(".anim-fade-up, .anim-fade-left, .anim-fade-right")
  .forEach((el) => {
    scrollObserver.observe(el);
  });

// ==================== DISH CARD STAGGER ====================

const gridObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.querySelectorAll(".dish-card").forEach((card, i) => {
        card.style.transitionDelay = `${i * 0.1}s`;
        card.classList.add("is-visible");
      });
      gridObserver.unobserve(entry.target);
    });
  },
  { threshold: 0.08 },
);

document
  .querySelectorAll(".dishes-grid")
  .forEach((grid) => gridObserver.observe(grid));

// ==================== PROVINCE CARD STAGGER ====================

const provObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.querySelectorAll(".prov-card").forEach((card) => {
        card.classList.add("is-visible");
      });
      provObserver.unobserve(entry.target);
    });
  },
  { threshold: 0.05 },
);

const provGrid = document.getElementById("provGrid");
if (provGrid) provObserver.observe(provGrid);

// ==================== COUNTER ANIMATION ====================

const counterObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const target = parseInt(el.dataset.target, 10);
      const duration = 1800;
      const startTime = performance.now();

      function tick(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(ease * target);
        if (progress < 1) requestAnimationFrame(tick);
      }

      requestAnimationFrame(tick);
      counterObserver.unobserve(el);
    });
  },
  { threshold: 0.6 },
);

document
  .querySelectorAll(".stat-num[data-target]")
  .forEach((el) => counterObserver.observe(el));

// ==================== USER DROPDOWN ====================

const userMenuWrap = document.getElementById("userMenuWrap");
const userBtn      = document.getElementById("userBtn");
const userDropdown = document.getElementById("userDropdown");
const udGuest      = document.getElementById("udGuest");
const udUser       = document.getElementById("udUser");
const loginBtn     = document.getElementById("loginBtn");
const registerBtn  = document.getElementById("registerBtn");
const logoutBtn    = document.getElementById("logoutBtn");

let isLoggedIn = false;

function openDropdown() {
  userDropdown.classList.add("is-open");
}

function closeDropdown() {
  userDropdown.classList.remove("is-open");
}

function setLoggedIn(name, email) {
  isLoggedIn = true;
  document.getElementById("udName").textContent  = name;
  document.getElementById("udEmail").textContent = email;
  // Avatar: initials từ tên
  const initials = name.split(" ").map(w => w[0]).slice(-2).join("").toUpperCase();
  document.getElementById("udAvatar").textContent = initials;

  udGuest.style.display = "none";
  udUser.style.display  = "block";
  userBtn.classList.add("is-logged-in");
  userBtn.querySelector("i").className = "fas fa-user-check";
}

function setLoggedOut() {
  isLoggedIn = false;
  udUser.style.display  = "none";
  udGuest.style.display = "";
  userBtn.classList.remove("is-logged-in");
  userBtn.querySelector("i").className = "fas fa-user";
}

userBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  userDropdown.classList.contains("is-open") ? closeDropdown() : openDropdown();
});

// Đóng khi click ngoài
document.addEventListener("click", (e) => {
  if (!userMenuWrap?.contains(e.target)) closeDropdown();
});

loginBtn?.addEventListener("click", () => {
  closeDropdown();
  openAuthModal("login");
});

registerBtn?.addEventListener("click", () => {
  closeDropdown();
  openAuthModal("register");
});

logoutBtn?.addEventListener("click", () => {
  setLoggedOut();
  closeDropdown();
});

// ==================== AUTH MODAL LOGIC ====================

const authOverlay  = document.getElementById("authOverlay");
const authClose    = document.getElementById("authClose");
const loginPanel   = document.getElementById("loginPanel");
const registerPanel = document.getElementById("registerPanel");
const goRegister   = document.getElementById("goRegister");
const goLogin      = document.getElementById("goLogin");
const loginForm    = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const pwStrength   = document.getElementById("pwStrength");
const pwLabel      = document.getElementById("pwLabel");

function openAuthModal(panel = "login") {
  showPanel(panel, false);
  authOverlay.classList.add("is-open");
  document.body.style.overflow = "hidden";
}

function closeAuthModal() {
  authOverlay.classList.remove("is-open");
  document.body.style.overflow = "";
  setTimeout(() => {
    resetForm(loginForm);
    resetForm(registerForm);
    if (pwStrength) pwStrength.removeAttribute("data-level");
    if (pwLabel) pwLabel.textContent = "";
  }, 300);
}

function showPanel(name, fromRight = true) {
  const show = name === "login" ? loginPanel : registerPanel;
  const hide = name === "login" ? registerPanel : loginPanel;
  hide.style.display = "none";
  show.style.display = "";
  show.classList.remove("slide-left");
  void show.offsetWidth; // reflow để restart animation
  if (!fromRight) show.classList.add("slide-left");
  else show.classList.remove("slide-left");
}

// Mở / đóng
authClose?.addEventListener("click", closeAuthModal);
authOverlay?.addEventListener("click", (e) => {
  if (e.target === authOverlay) closeAuthModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeAuthModal();
});

// Chuyển panel
goRegister?.addEventListener("click", () => showPanel("register", true));
goLogin?.addEventListener("click", () => showPanel("login", false));

// ── Hiện / ẩn mật khẩu ──
document.querySelectorAll(".toggle-pw").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = btn.previousElementSibling;
    const isText = input.type === "text";
    input.type = isText ? "password" : "text";
    btn.querySelector("i").className = isText ? "fas fa-eye" : "fas fa-eye-slash";
  });
});

// ── Độ mạnh mật khẩu ──
function calcStrength(pw) {
  let score = 0;
  if (pw.length >= 8)  score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return 1;
  if (score === 2) return 2;
  if (score === 3) return 3;
  return 4;
}

const strengthLabels = ["", "Yếu", "Trung bình", "Khá mạnh", "Rất mạnh"];

document.getElementById("regPassword")?.addEventListener("input", function () {
  if (!pwStrength) return;
  const val = this.value;
  if (!val) {
    pwStrength.removeAttribute("data-level");
    if (pwLabel) pwLabel.textContent = "";
    return;
  }
  const level = calcStrength(val);
  pwStrength.dataset.level = level;
  if (pwLabel) pwLabel.textContent = strengthLabels[level];
});

// ── Validation helpers ──
function setError(fieldEl, msg) {
  fieldEl.classList.add("has-error");
  fieldEl.classList.remove("is-valid");
  fieldEl.querySelector(".field-error").textContent = msg;
}

function setValid(fieldEl) {
  fieldEl.classList.remove("has-error");
  fieldEl.classList.add("is-valid");
  fieldEl.querySelector(".field-error").textContent = "";
}

function resetForm(form) {
  if (!form) return;
  form.reset();
  form.querySelectorAll(".auth-field").forEach((f) => {
    f.classList.remove("has-error", "is-valid");
    f.querySelector(".field-error").textContent = "";
  });
}

function isValidEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

// ── Submit đăng nhập ──
loginForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  let ok = true;

  const emailField = document.getElementById("lf-email");
  const pwField    = document.getElementById("lf-password");
  const email = document.getElementById("loginEmail").value.trim();
  const pw    = document.getElementById("loginPassword").value;

  if (!email) { setError(emailField, "Vui lòng nhập email."); ok = false; }
  else if (!isValidEmail(email)) { setError(emailField, "Email không hợp lệ."); ok = false; }
  else setValid(emailField);

  if (!pw) { setError(pwField, "Vui lòng nhập mật khẩu."); ok = false; }
  else if (pw.length < 6) { setError(pwField, "Mật khẩu tối thiểu 6 ký tự."); ok = false; }
  else setValid(pwField);

  if (!ok) return;

  // Giả lập đăng nhập thành công (sẽ kết nối backend sau)
  const submitBtn = loginForm.querySelector(".auth-submit");
  submitBtn.classList.add("loading");
  submitBtn.querySelector(".submit-text").textContent = "Đang xử lý...";

  setTimeout(() => {
    submitBtn.classList.remove("loading");
    submitBtn.querySelector(".submit-text").textContent = "Đăng nhập";
    const name = email.split("@")[0].replace(/[._]/g, " ");
    const displayName = name.charAt(0).toUpperCase() + name.slice(1);
    setLoggedIn(displayName, email);
    closeAuthModal();
  }, 1200);
});

// ── Submit đăng ký ──
registerForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  let ok = true;

  const nameField    = document.getElementById("rf-name");
  const emailField   = document.getElementById("rf-email");
  const pwField      = document.getElementById("rf-password");
  const confirmField = document.getElementById("rf-confirm");

  const name    = document.getElementById("regName").value.trim();
  const email   = document.getElementById("regEmail").value.trim();
  const pw      = document.getElementById("regPassword").value;
  const confirm = document.getElementById("regConfirm").value;

  if (!name || name.length < 2) { setError(nameField, "Vui lòng nhập họ và tên."); ok = false; }
  else setValid(nameField);

  if (!email) { setError(emailField, "Vui lòng nhập email."); ok = false; }
  else if (!isValidEmail(email)) { setError(emailField, "Email không hợp lệ."); ok = false; }
  else setValid(emailField);

  if (!pw) { setError(pwField, "Vui lòng nhập mật khẩu."); ok = false; }
  else if (pw.length < 8) { setError(pwField, "Mật khẩu tối thiểu 8 ký tự."); ok = false; }
  else setValid(pwField);

  if (!confirm) { setError(confirmField, "Vui lòng xác nhận mật khẩu."); ok = false; }
  else if (pw && confirm !== pw) { setError(confirmField, "Mật khẩu không khớp."); ok = false; }
  else if (pw) setValid(confirmField);

  if (!ok) return;

  const submitBtn = registerForm.querySelector(".auth-submit");
  submitBtn.classList.add("loading");
  submitBtn.querySelector(".submit-text").textContent = "Đang tạo tài khoản...";

  setTimeout(() => {
    submitBtn.classList.remove("loading");
    submitBtn.querySelector(".submit-text").textContent = "Đăng ký";
    setLoggedIn(name, email);
    closeAuthModal();
  }, 1400);
});

// ==================== FORGOT PASSWORD FLOW ====================

const forgotPanel   = document.getElementById("forgotPanel");
const otpPanel      = document.getElementById("otpPanel");
const newPwPanel    = document.getElementById("newPwPanel");
const successPanel  = document.getElementById("successPanel");
const forgotForm    = document.getElementById("forgotForm");
const otpForm       = document.getElementById("otpForm");
const newPwForm     = document.getElementById("newPwForm");
const otpBoxes      = document.querySelectorAll(".otp-box");
const otpResendBtn  = document.getElementById("otpResend");
const otpCountdown  = document.getElementById("otpCountdown");
const otpTargetEmail = document.getElementById("otpTargetEmail");
const otpError      = document.getElementById("otpError");
const newPwStrength = document.getElementById("newPwStrength");
const newPwLabel    = document.getElementById("newPwLabel");

let otpTimer = null;
let forgotEmail = "";
// Mã OTP giả để demo (backend sẽ xử lý sau)
const DEMO_OTP = "123456";

// ── Mở panel quên mật khẩu ──
document.querySelector(".auth-forgot")?.addEventListener("click", (e) => {
  e.preventDefault();
  showPanel("forgot", true);
});

document.getElementById("backToLogin")?.addEventListener("click", () => {
  clearOtpTimer();
  showPanel("login", false);
});

document.getElementById("backToForgot")?.addEventListener("click", () => {
  clearOtpTimer();
  resetOtp();
  showPanel("forgot", false);
});

// ── Bước 1: Gửi email ──
forgotForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  const emailField = document.getElementById("ff-email");
  const val = document.getElementById("forgotEmail").value.trim();

  if (!val) { setError(emailField, "Vui lòng nhập email."); return; }
  if (!isValidEmail(val)) { setError(emailField, "Email không hợp lệ."); return; }
  setValid(emailField);

  forgotEmail = val;
  const btn = forgotForm.querySelector(".auth-submit");
  btn.classList.add("loading");
  btn.querySelector(".submit-text").textContent = "Đang gửi...";

  setTimeout(() => {
    btn.classList.remove("loading");
    btn.querySelector(".submit-text").textContent = "Gửi mã xác nhận";
    if (otpTargetEmail) otpTargetEmail.textContent = forgotEmail;
    showPanel("otp", true);
    startOtpTimer();
    setTimeout(() => otpBoxes[0]?.focus(), 300);
  }, 1100);
});

// ── OTP: điều hướng giữa các ô ──
otpBoxes.forEach((box, i) => {
  box.addEventListener("input", () => {
    const v = box.value.replace(/\D/g, "");
    box.value = v;
    box.classList.toggle("is-filled", !!v);
    if (v && i < otpBoxes.length - 1) otpBoxes[i + 1].focus();
    if (otpError) otpError.textContent = "";
  });

  box.addEventListener("keydown", (e) => {
    if (e.key === "Backspace" && !box.value && i > 0) {
      otpBoxes[i - 1].value = "";
      otpBoxes[i - 1].classList.remove("is-filled");
      otpBoxes[i - 1].focus();
    }
  });

  box.addEventListener("paste", (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    [...text].forEach((ch, j) => {
      if (otpBoxes[j]) {
        otpBoxes[j].value = ch;
        otpBoxes[j].classList.add("is-filled");
      }
    });
    const next = Math.min(text.length, otpBoxes.length - 1);
    otpBoxes[next]?.focus();
  });
});

// ── OTP: đếm ngược & gửi lại ──
function startOtpTimer(seconds = 60) {
  clearOtpTimer();
  let remaining = seconds;
  if (otpCountdown) otpCountdown.textContent = remaining;
  if (otpResendBtn) otpResendBtn.disabled = true;

  otpTimer = setInterval(() => {
    remaining--;
    if (otpCountdown) otpCountdown.textContent = remaining;
    if (remaining <= 0) {
      clearOtpTimer();
      if (otpResendBtn) {
        otpResendBtn.disabled = false;
        otpResendBtn.textContent = "Gửi lại mã";
      }
    }
  }, 1000);
}

function clearOtpTimer() {
  clearInterval(otpTimer);
}

function resetOtp() {
  otpBoxes.forEach((b) => { b.value = ""; b.classList.remove("is-filled", "otp-shake"); });
  if (otpError) otpError.textContent = "";
  if (otpResendBtn) {
    otpResendBtn.disabled = true;
    otpResendBtn.innerHTML = 'Gửi lại (<span id="otpCountdown">60</span>s)';
  }
}

otpResendBtn?.addEventListener("click", () => {
  resetOtp();
  startOtpTimer();
  otpBoxes[0]?.focus();
});

// ── Bước 2: Xác nhận OTP ──
otpForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  const entered = [...otpBoxes].map((b) => b.value).join("");

  if (entered.length < 6) {
    shakeOtp();
    if (otpError) otpError.textContent = "Vui lòng nhập đủ 6 chữ số.";
    return;
  }

  if (entered !== DEMO_OTP) {
    shakeOtp();
    if (otpError) otpError.textContent = "Mã không đúng. Vui lòng thử lại.";
    return;
  }

  clearOtpTimer();
  const btn = otpForm.querySelector(".auth-submit");
  btn.classList.add("loading");
  btn.querySelector(".submit-text").textContent = "Đang xác nhận...";

  setTimeout(() => {
    btn.classList.remove("loading");
    btn.querySelector(".submit-text").textContent = "Xác nhận";
    showPanel("reset", true);
    setTimeout(() => document.getElementById("newPwInput")?.focus(), 300);
  }, 900);
});

function shakeOtp() {
  otpBoxes.forEach((b) => {
    b.classList.remove("otp-shake");
    void b.offsetWidth;
    b.classList.add("otp-shake");
  });
}

// ── Bước 3: Mật khẩu mới ──
document.getElementById("newPwInput")?.addEventListener("input", function () {
  if (!newPwStrength) return;
  const val = this.value;
  if (!val) { newPwStrength.removeAttribute("data-level"); if (newPwLabel) newPwLabel.textContent = ""; return; }
  const level = calcStrength(val);
  newPwStrength.dataset.level = level;
  if (newPwLabel) newPwLabel.textContent = strengthLabels[level];
});

newPwForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  let ok = true;

  const pwField  = document.getElementById("np-password");
  const cfField  = document.getElementById("np-confirm");
  const pw  = document.getElementById("newPwInput").value;
  const cf  = document.getElementById("newPwConfirm").value;

  if (!pw || pw.length < 8) { setError(pwField, "Mật khẩu tối thiểu 8 ký tự."); ok = false; }
  else setValid(pwField);

  if (!cf) { setError(cfField, "Vui lòng xác nhận mật khẩu."); ok = false; }
  else if (cf !== pw) { setError(cfField, "Mật khẩu không khớp."); ok = false; }
  else if (pw) setValid(cfField);

  if (!ok) return;

  const btn = newPwForm.querySelector(".auth-submit");
  btn.classList.add("loading");
  btn.querySelector(".submit-text").textContent = "Đang cập nhật...";

  setTimeout(() => {
    showPanel("success", true);
    // Thanh tiến trình đóng tự động
    requestAnimationFrame(() => {
      const bar = document.getElementById("successBar");
      if (bar) setTimeout(() => { bar.style.width = "100%"; }, 50);
    });
    setTimeout(() => closeAuthModal(), 2700);
  }, 1000);
});

// ── Mở rộng showPanel để hỗ trợ các panel mới ──
const _showPanelOrig = showPanel;
showPanel = function (name, fromRight = true) {
  const allPanels = [loginPanel, registerPanel, forgotPanel, otpPanel, newPwPanel, successPanel];
  const map = {
    login: loginPanel, register: registerPanel,
    forgot: forgotPanel, otp: otpPanel,
    reset: newPwPanel, success: successPanel,
  };
  const show = map[name];
  if (!show) return;

  allPanels.forEach((p) => { if (p && p !== show) p.style.display = "none"; });
  show.style.display = "";
  show.classList.remove("slide-left");
  void show.offsetWidth;
  if (!fromRight) show.classList.add("slide-left");
};

// ==================== SMOOTH SCROLL ====================

document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
  anchor.addEventListener("click", (e) => {
    const target = document.querySelector(anchor.getAttribute("href"));
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});
