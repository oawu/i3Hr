/**
 * 主應用邏輯 - i3 帳號管理
 */
const { createApp, ref, computed, onMounted, defineAsyncComponent } = Vue;

const BUILD_VERSION = '__BUILD_VERSION__';

// 工具註冊表
const tools = {
  'new-hire': { js: 'tools/new-hire/new-hire.js', css: 'tools/new-hire/new-hire.css', global: 'NewHireTool', title: '新人帳號申請' },
  'offboarding': { js: 'tools/offboarding/offboarding.js', css: 'tools/offboarding/offboarding.css', global: 'OffboardingTool', title: '員工離職申請' }
};

const APP_TITLE = 'i3 帳號管理';

// 組件快取
const _cache = {};

// 動態載入 CSS
function loadCSS(href) {
  if (document.querySelector(`link[href="${href}"]`)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = resolve;
    link.onerror = reject;
    document.head.appendChild(link);
  });
}

// 動態載入 JS
function loadJS(src) {
  if (document.querySelector(`script[src="${src}"]`)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.body.appendChild(script);
  });
}

// 取得非同步組件（依 key 快取）
function getAsyncComponent(key) {
  if (_cache[key]) return _cache[key];
  const info = tools[key];
  if (!info) return null;
  _cache[key] = defineAsyncComponent({
    loader: async () => {
      await Promise.all([loadJS(info.js), loadCSS(info.css)]);
      return (0, eval)(info.global);
    },
    loadingComponent: {
      template: '<div class="tool-loading"><div class="loading-spinner"></div><p>載入中...</p></div>'
    },
    delay: 200
  });
  return _cache[key];
}

createApp({
  setup() {
    // 彩蛋狀態
    const titleOverride = ref('');
    const titleFlipping = ref(false);
    const idle = ref(false);

    // === Hash 路由 ===
    const currentRoute = ref('');

    // 根據路由動態計算標題
    const routeTitle = computed(() => {
      const route = currentRoute.value;
      return (route && tools[route]) ? tools[route].title : APP_TITLE;
    });

    const titleText = computed(() => titleOverride.value || routeTitle.value);

    function updateRoute() {
      const hash = location.hash.replace(/^#\/?/, '');
      if (hash && !tools[hash]) { location.hash = '/'; return; }
      currentRoute.value = hash;
      // 更新瀏覽器標籤標題
      document.title = (hash && tools[hash]) ? tools[hash].title : APP_TITLE;
    }

    const currentComponent = computed(() => {
      const route = currentRoute.value;
      if (!route || !tools[route]) return null;
      return getAsyncComponent(route);
    });

    // === 彩蛋 B1: Konami Code ===
    const konamiSeq = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];
    let konamiIdx = 0;

    function onKonamiKey(e) {
      if (e.key === konamiSeq[konamiIdx]) {
        konamiIdx++;
        if (konamiIdx === konamiSeq.length) {
          konamiIdx = 0;
          triggerEmojiRain();
        }
      } else {
        konamiIdx = e.key === konamiSeq[0] ? 1 : 0;
      }
    }

    function triggerEmojiRain() {
      const emojis = ['🎉','🎊','✨','🥳','🎯','💫','🌟','⭐','🔥','💥'];
      const app = document.getElementById('app');
      app.classList.add('hue-rotate');
      for (let i = 0; i < 15; i++) {
        const el = document.createElement('div');
        el.className = 'emoji-rain';
        el.textContent = emojis[Math.floor(Math.random() * emojis.length)];
        el.style.left = Math.random() * 100 + 'vw';
        el.style.animationDuration = (2 + Math.random() * 2) + 's';
        el.style.animationDelay = Math.random() * 0.5 + 's';
        document.body.appendChild(el);
      }
      setTimeout(() => {
        app.classList.remove('hue-rotate');
        document.querySelectorAll('.emoji-rain').forEach(el => el.remove());
      }, 3000);
    }

    // === 彩蛋 B2: 標題連點 7 次翻轉 ===
    let titleClickCount = 0;
    let titleClickTimer = null;

    function onTitleClick() {
      titleClickCount++;
      clearTimeout(titleClickTimer);
      titleClickTimer = setTimeout(() => { titleClickCount = 0; }, 1000);
      if (titleClickCount >= 7) {
        titleClickCount = 0;
        titleFlipping.value = true;
        titleOverride.value = routeTitle.value + ' ✨';
        setTimeout(() => {
          titleFlipping.value = false;
          titleOverride.value = '';
        }, 2000);
      }
    }

    // === 彩蛋 B3: 閒置 3 分鐘 ZZZ ===
    let idleTimer = null;
    const IDLE_TIMEOUT = 3 * 60 * 1000;

    function resetIdle() {
      idle.value = false;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { idle.value = true; }, IDLE_TIMEOUT);
    }

    onMounted(() => {
      // Hash 路由
      window.addEventListener('hashchange', updateRoute);
      updateRoute();

      // Konami Code 監聽
      window.addEventListener('keydown', onKonamiKey);

      // 閒置偵測
      ['mousemove', 'keydown', 'click', 'touchstart'].forEach(evt => {
        window.addEventListener(evt, resetIdle, { passive: true });
      });
      resetIdle();

      // Service Worker 註冊（僅 HTTPS 環境）
      if ('serviceWorker' in navigator && location.protocol === 'https:') {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      }

      // Console 歡迎訊息
      const ver = BUILD_VERSION.startsWith('__') ? 'dev' : BUILD_VERSION;
      console.log('%c🛠 i3 帳號管理 %c' + ver, 'font-size:20px;font-weight:bold;color:#4f46e5', 'font-size:14px;color:#888');
      console.log('%c⚡ Powered by i3data.tw', 'font-size:12px;color:#666');
    });

    const buildVersion = computed(() => BUILD_VERSION.startsWith('__') ? '' : BUILD_VERSION);

    return {
      currentRoute, currentComponent,
      titleText, titleFlipping, idle, onTitleClick, buildVersion
    };
  }
})
.mount('#app');
