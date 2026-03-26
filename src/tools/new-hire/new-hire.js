/**
 * 新人帳號申請工具
 * 三步驟表單：選擇單位 → 填寫基本資料 → 選擇申請項目 → 產生 PDF
 */

// 共用快取：fontkit / 字型 / pinyin 跨工具共享，避免重複下載
if (!window._sharedPdfCache) {
  window._sharedPdfCache = { fontkitLoaded: false, fontBytes: null, pinyinLoaded: false };
}

async function ensureFontkit() {
  const c = window._sharedPdfCache;
  if (c.fontkitLoaded) return;
  if (document.querySelector('script[src*="fontkit"]')) { c.fontkitLoaded = true; return; }
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://unpkg.com/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js';
    s.onload = () => { c.fontkitLoaded = true; resolve(); };
    s.onerror = () => reject(new Error('fontkit 載入失敗'));
    document.body.appendChild(s);
  });
}

async function fetchFont() {
  const c = window._sharedPdfCache;
  if (c.fontBytes) return c.fontBytes;
  const res = await fetch('https://cdn.jsdelivr.net/gh/googlefonts/noto-cjk@main/Sans/SubsetOTF/TC/NotoSansTC-Regular.otf');
  if (!res.ok) throw new Error('字型下載失敗 (' + res.status + ')');
  c.fontBytes = await res.arrayBuffer();
  return c.fontBytes;
}

async function ensurePinyin() {
  const c = window._sharedPdfCache;
  if (c.pinyinLoaded) return;
  if (window.pinyinPro) { c.pinyinLoaded = true; return; }
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/pinyin-pro@3.28.0/dist/index.js';
    s.onload = () => { c.pinyinLoaded = true; resolve(); };
    s.onerror = () => reject(new Error('拼音庫載入失敗'));
    document.body.appendChild(s);
  });
}

const NewHireTool = {
  template: `<div class="new-hire-tool" v-cloak>
    <!-- 步驟指示器 -->
    <div class="step-indicator">
      <div v-for="s in 4" :key="s" class="step-dot" :class="{ active: currentStep === s, done: currentStep > s }">
        <span class="dot-num">{{ currentStep > s ? '✓' : s }}</span>
        <span class="dot-label">{{ ['選擇單位', '基本資料', '申請項目', '完成'][s - 1] }}</span>
      </div>
    </div>

    <!-- Step 1: 選擇單位 -->
    <section class="step-section" v-if="currentStep === 1">
      <h2 class="section-title">請選擇所屬單位</h2>
      <div class="dept-grid">
        <div v-for="dept in departments" :key="dept.name"
             class="dept-card" :class="{ active: selectedDept === dept.name }"
             @click="selectDept(dept.name)">
          <span class="dept-icon">{{ dept.icon }}</span>
          <span class="dept-name">{{ dept.name }}</span>
          <span v-if="dept.desc" class="dept-desc">{{ dept.desc }}</span>
        </div>
      </div>
      <div v-if="selectedDept === '其他'" class="custom-dept-wrap">
        <input class="input" v-model="customDept" placeholder="請輸入單位名稱" @keydown.enter="currentStep = 2">
      </div>
      <div class="step-actions">
        <button class="btn btn-primary" :disabled="!canGoStep2" @click="currentStep = 2">下一步</button>
      </div>
    </section>

    <!-- Step 2: 填寫基本資料 -->
    <section class="step-section" v-if="currentStep === 2">
      <h2 class="section-title">填寫基本資料</h2>
      <div class="form-group">
        <label class="form-label">中文名稱 <span class="required">*</span></label>
        <p class="field-desc">身分證上的全名</p>
        <input class="input" v-model.trim="chineseName" placeholder="吳政賢">
        <p class="field-error" v-if="errors.chineseName">{{ errors.chineseName }}</p>
      </div>
      <div class="form-group">
        <label class="form-label">英文名稱 <span class="required">*</span></label>
        <p class="field-desc">用於建立公司信箱及各系統帳號，若無英文名稱可點擊右方按鈕以中文姓名產生拼音</p>
        <div class="input-with-btn">
          <input class="input" v-model.trim="englishName" placeholder="oa" @input="onEnglishInput">
          <button class="btn btn-secondary btn-sm" :disabled="!chineseName || pinyinConverting" @click="convertToPinyin">
            <template v-if="pinyinConverting">轉換中...</template>
            <template v-else>中文轉拼音</template>
          </button>
        </div>
        <p class="email-preview" v-if="englishName && !errors.englishName">公司信箱預覽：{{ englishName }}@i3fresh.tw</p>
        <p class="field-error" v-if="errors.englishName">{{ errors.englishName }}</p>
      </div>
      <div class="form-group">
        <label class="form-label">手機號碼</label>
        <p class="field-desc">用於公司通訊錄及帳號驗證</p>
        <input class="input" type="tel" v-model.trim="phone" placeholder="0987654321">
        <p class="field-error" v-if="errors.phone">{{ errors.phone }}</p>
      </div>
      <div class="form-group">
        <label class="form-label">私人信箱</label>
        <p class="field-desc">用於接收帳號開通通知（公司信箱建立前的聯繫管道）</p>
        <input class="input" type="email" v-model.trim="personalEmail" placeholder="oa.wu@gmail.com">
        <p class="field-error" v-if="errors.personalEmail">{{ errors.personalEmail }}</p>
      </div>
      <div class="step-actions">
        <button class="btn btn-secondary" @click="currentStep = 1">上一步</button>
        <button class="btn btn-primary" @click="validateAndGoStep3">下一步</button>
      </div>
    </section>

    <!-- Step 3: 選擇申請項目 -->
    <section class="step-section" v-if="currentStep === 3">
      <h2 class="section-title">選擇申請項目</h2>
      <div class="account-list">

        <!-- 1. 公司信箱 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.companyEmail"> 公司信箱</label>
          <div v-if="accounts.companyEmail" class="sub-options">
            <label class="radio-label"><input type="radio" v-model="emailDomain" value="i3fresh.tw"> i3fresh.tw</label>
            <label class="radio-label"><input type="radio" v-model="emailDomain" value="i3bigdata.com"> i3bigdata.com</label>
            <p class="field-error" v-if="emailDomainError">請選擇信箱網域</p>
          </div>
        </div>

        <!-- 2. 愛上新鮮後台 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.webedit"> 愛上新鮮後台 (webedit)</label>
        </div>

        <!-- 3. O2C 內部帳號 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.o2cInternal"> O2C 內部帳號</label>
        </div>

        <!-- 4. 員工購物後台 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.o2cExternal"> 員工購物後台 (O2C 外部帳號)</label>
        </div>

        <!-- 5. CMS 帳號 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.cms"> CMS 帳號</label>
        </div>

        <!-- 6. Barcode 帳號 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.barcode"> Barcode 帳號</label>
        </div>

        <!-- 7. 特殊軟體 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.specialSoftware"> 特殊軟體</label>
          <div v-if="accounts.specialSoftware" class="sub-options">
            <div class="tag-input-wrap">
              <div class="tags-row" v-if="softwareTags.length">
                <span v-for="(tag, i) in softwareTags" :key="i" class="tag">
                  {{ tag }} <span class="tag-remove" @click="removeSoftwareTag(i)">&times;</span>
                </span>
              </div>
              <div class="input-with-btn">
                <input class="input tag-input" v-model="newSoftwareTag" placeholder="輸入軟體名稱">
                <button class="btn btn-secondary btn-sm" :disabled="!newSoftwareTag.trim()" @click="addSoftwareTag">新增</button>
              </div>
            </div>
          </div>
        </div>

        <!-- 8. VPN 帳號 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.vpn"> VPN 帳號</label>
          <div v-if="accounts.vpn" class="sub-options">
            <div class="form-group compact">
              <label class="form-label">使用期間</label>
              <input class="input" v-model="vpnPeriod" placeholder="2026/03 ~ 2026/09">
            </div>
            <div class="form-group compact">
              <label class="form-label">用途</label>
              <input class="input" v-model="vpnPurpose" placeholder="遠端開發">
            </div>
          </div>
        </div>

        <!-- 9. 工作名片 -->
        <div class="account-item">
          <label class="checkbox-label"><input type="checkbox" v-model="accounts.businessCard"> 工作名片</label>
        </div>
      </div>

      <div class="step-actions">
        <button class="btn btn-secondary" @click="currentStep = 2">上一步</button>
        <button class="btn btn-primary" :disabled="pdfGenerating" @click="generatePdf">
          <template v-if="pdfGenerating"><span class="loading-spinner small"></span> 產生中...</template>
          <template v-else>產生 PDF 下載</template>
        </button>
      </div>
    </section>

    <!-- Step 4: 完成 -->
    <section class="step-section" v-if="currentStep === 4">
      <div class="done-card">
        <div class="done-icon">✅</div>
        <h2 class="done-title">申請表已產生</h2>
        <p class="done-desc">PDF 檔案已下載至您的裝置</p>
      </div>

      <div class="summary-card">
        <h3 class="summary-heading">申請摘要</h3>
        <div class="summary-row"><span class="summary-label">申請單位</span><span>{{ finalDept }}</span></div>
        <div class="summary-row"><span class="summary-label">中文姓名</span><span>{{ chineseName }}</span></div>
        <div class="summary-row"><span class="summary-label">英文名稱</span><span>{{ englishName }}</span></div>
        <div class="summary-row" v-if="phone"><span class="summary-label">手機號碼</span><span>{{ phone }}</span></div>
        <div class="summary-row" v-if="personalEmail"><span class="summary-label">私人信箱</span><span>{{ personalEmail }}</span></div>
        <div class="summary-row"><span class="summary-label">申請項目</span><span>{{ checkedItemsText }}</span></div>
      </div>

      <div class="reminder-card">
        <div class="reminder-icon">📨</div>
        <h3 class="reminder-title">後續步驟</h3>
        <ol class="reminder-list">
          <li>請將下載的 <strong>PDF 申請表以 Email 附件</strong>寄送給 IT 資訊部門進行帳號開設</li>
          <li>帳號開通後，IT 將透過私人信箱或公司信箱通知</li>
        </ol>
      </div>

      <div class="step-actions">
        <button class="btn btn-secondary" @click="currentStep = 3">上一步</button>
        <button class="btn btn-primary" @click="resetForm">建立新的申請</button>
      </div>
    </section>
  </div>`,

  setup() {
    const { ref, reactive, computed, watch } = Vue;

    const currentStep = ref(1);

    // === Step 1: 單位 ===
    const departments = [
      { name: '行銷', icon: '📣' },
      { name: '丞德', icon: '🏭' },
      { name: '資訊', icon: '💻' },
      { name: '會計', icon: '🧮' },
      { name: '客服', icon: '🎧' },
      { name: '營業', icon: '💼' },
      { name: '採購', icon: '🛒' },
      { name: '代營運', icon: '🤝' },
      { name: '其他', icon: '📝' }
    ];
    const selectedDept = ref('');
    const customDept = ref('');

    function selectDept(name) {
      selectedDept.value = name;
      if (name !== '其他') customDept.value = '';
    }

    const finalDept = computed(() => selectedDept.value === '其他' ? customDept.value.trim() : selectedDept.value);
    const canGoStep2 = computed(() => !!finalDept.value);

    // === Step 2: 基本資料 ===
    const chineseName = ref('');
    const englishName = ref('');
    const phone = ref('');
    const personalEmail = ref('');
    const errors = reactive({ chineseName: '', englishName: '', phone: '', personalEmail: '' });

    const pinyinConverting = ref(false);

    function onEnglishInput() {
      englishName.value = englishName.value.toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    async function convertToPinyin() {
      if (!chineseName.value) return;
      pinyinConverting.value = true;
      try {
        await ensurePinyin();
        const result = pinyinPro.pinyin(chineseName.value, { toneType: 'none', type: 'array' });
        englishName.value = result.join('').toLowerCase().replace(/[^a-z0-9]/g, '');
      } catch (err) {
        console.error('拼音轉換失敗:', err);
        alert('拼音轉換失敗：' + err.message);
      } finally {
        pinyinConverting.value = false;
      }
    }

    function validateStep2() {
      let valid = true;
      errors.chineseName = '';
      errors.englishName = '';
      errors.phone = '';
      errors.personalEmail = '';

      if (!chineseName.value) { errors.chineseName = '請輸入中文名稱'; valid = false; }
      if (!englishName.value) { errors.englishName = '請輸入英文名稱'; valid = false; }
      else if (!/^[a-z][a-z0-9]*$/.test(englishName.value)) { errors.englishName = '只允許小寫英文及數字，且以英文開頭'; valid = false; }

      if (phone.value && !/^09\d{8}$/.test(phone.value)) { errors.phone = '手機格式：09 開頭共 10 碼'; valid = false; }
      if (personalEmail.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail.value)) { errors.personalEmail = '信箱格式不正確'; valid = false; }

      return valid;
    }

    function validateAndGoStep3() {
      if (validateStep2()) currentStep.value = 3;
    }

    // === Step 3: 申請項目 ===
    const accounts = reactive({
      companyEmail: false,
      webedit: false,
      o2cInternal: false,
      o2cExternal: false,
      cms: false,
      barcode: false,
      specialSoftware: false,
      vpn: false,
      businessCard: false
    });

    const emailDomain = ref('');
    const emailDomainError = ref(false);
    watch(emailDomain, () => { emailDomainError.value = false; });
    const softwareTags = ref([]);
    const newSoftwareTag = ref('');
    const vpnPeriod = ref('');
    const vpnPurpose = ref('');

    function addSoftwareTag() {
      const tag = newSoftwareTag.value.trim();
      if (tag && !softwareTags.value.includes(tag)) {
        softwareTags.value.push(tag);
      }
      newSoftwareTag.value = '';
    }

    function removeSoftwareTag(index) {
      softwareTags.value.splice(index, 1);
    }

    // === PDF 產生 ===
    const pdfGenerating = ref(false);

    async function generatePdf() {
      // 驗證：勾選公司信箱必須選網域
      emailDomainError.value = accounts.companyEmail && !emailDomain.value;
      if (emailDomainError.value) return;

      pdfGenerating.value = true;
      try {
        await ensureFontkit();
        const fontBytes = await fetchFont();

        const { PDFDocument, rgb } = PDFLib;
        const pdfDoc = await PDFDocument.create();
        pdfDoc.registerFontkit(fontkit);

        const font = await pdfDoc.embedFont(fontBytes);
        const page = pdfDoc.addPage([595.28, 841.89]); // A4

        const margin = 50;
        const contentWidth = 595.28 - margin * 2;
        let y = 841.89 - margin;
        const black = rgb(0, 0, 0);
        const gray = rgb(0.4, 0.4, 0.4);
        const lineColor = rgb(0.8, 0.8, 0.8);

        // Helper: 畫文字
        function drawText(text, x, yPos, size, color) {
          page.drawText(text, { x, y: yPos, size, font, color: color || black });
        }

        // Helper: 畫橫線
        function drawLine(yPos) {
          page.drawLine({ start: { x: margin, y: yPos }, end: { x: 595.28 - margin, y: yPos }, thickness: 0.5, color: lineColor });
        }

        // === 標題 ===
        const title = '新人帳號申請表';
        const titleSize = 20;
        const titleWidth = font.widthOfTextAtSize(title, titleSize);
        drawText(title, (595.28 - titleWidth) / 2, y - titleSize, titleSize);
        y -= titleSize + 10;

        // 日期
        const today = new Date();
        const dateStr = '申請日期：' + today.getFullYear() + '/' + String(today.getMonth() + 1).padStart(2, '0') + '/' + String(today.getDate()).padStart(2, '0');
        const dateWidth = font.widthOfTextAtSize(dateStr, 11);
        drawText(dateStr, 595.28 - margin - dateWidth, y - 11, 11, gray);
        y -= 25;
        drawLine(y);
        y -= 20;

        // === 基本資料 ===
        drawText('\u25A0 基本資料', margin, y - 14, 14);
        y -= 32;

        const infoLines = [
          '申請單位：' + finalDept.value,
          '中文姓名：' + chineseName.value,
          '英文名稱：' + englishName.value,
          '手機號碼：' + (phone.value || '（未填）'),
          '私人信箱：' + (personalEmail.value || '（未填）')
        ];
        for (const line of infoLines) {
          drawText(line, margin + 10, y - 12, 12);
          y -= 22;
        }
        y -= 5;
        drawLine(y);
        y -= 20;

        // === 申請項目 ===
        drawText('\u25A0 申請項目', margin, y - 14, 14);
        y -= 32;

        const items = [
          { key: 'companyEmail', label: '公司信箱', extra: accounts.companyEmail && emailDomain.value ? ' (' + emailDomain.value + ')' : '' },
          { key: 'webedit', label: '愛上新鮮後台 (webedit)' },
          { key: 'o2cInternal', label: 'O2C 內部帳號' },
          { key: 'o2cExternal', label: '員工購物後台 (O2C 外部帳號)' },
          { key: 'cms', label: 'CMS 帳號' },
          { key: 'barcode', label: 'Barcode 帳號' },
          { key: 'specialSoftware', label: '特殊軟體', extra: accounts.specialSoftware && softwareTags.value.length ? '：' + softwareTags.value.join(', ') : '' },
          { key: 'vpn', label: 'VPN 帳號' },
          { key: 'businessCard', label: '工作名片' }
        ];

        // Helper: 畫 checkbox（方塊 + 打勾），baselineY = 文字 baseline
        const checkSize = 10;
        function drawCheckbox(x, baselineY, checked) {
          const boxY = baselineY - 1;
          page.drawRectangle({ x, y: boxY, width: checkSize, height: checkSize, borderColor: black, borderWidth: 0.8, color: checked ? rgb(0.2, 0.6, 0.35) : undefined });
          if (checked) {
            const white = rgb(1, 1, 1);
            page.drawLine({ start: { x: x + 2, y: boxY + checkSize * 0.45 }, end: { x: x + checkSize * 0.4, y: boxY + 2 }, thickness: 1.5, color: white });
            page.drawLine({ start: { x: x + checkSize * 0.4, y: boxY + 2 }, end: { x: x + checkSize - 2, y: boxY + checkSize - 2 }, thickness: 1.5, color: white });
          }
        }

        const cbX = margin + 10;
        const labelX = cbX + checkSize + 6;

        for (const item of items) {
          const checked = accounts[item.key];
          const baseline = y - 12;
          drawCheckbox(cbX, baseline, checked);
          drawText(item.label + (item.extra || ''), labelX, baseline, 12);
          y -= 22;

          // VPN 額外資訊
          if (item.key === 'vpn' && checked) {
            if (vpnPeriod.value) {
              drawText('    期間：' + vpnPeriod.value, margin + 20, y - 11, 11, gray);
              y -= 20;
            }
            if (vpnPurpose.value) {
              drawText('    用途：' + vpnPurpose.value, margin + 20, y - 11, 11, gray);
              y -= 20;
            }
          }
        }

        y -= 5;
        drawLine(y);
        y -= 20;

        // === 簽核欄 ===
        drawText('\u25A0 簽核欄', margin, y - 14, 14);
        y -= 35;

        const signLines = ['製表人', '部門主管', '資訊長', '執行長'];
        for (const role of signLines) {
          drawText(role + '：________________    日期：______________', margin + 10, y - 12, 12);
          y -= 30;
        }

        // 下載
        const pdfBytes = await pdfDoc.save();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '新人帳號申請表_' + chineseName.value + '.pdf';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        currentStep.value = 4;
      } catch (err) {
        console.error('PDF 產生失敗:', err);
        alert('PDF 產生失敗：' + err.message);
      } finally {
        pdfGenerating.value = false;
      }
    }

    // === Step 4: 完成 ===
    const checkedItemsText = computed(() => {
      const labels = {
        companyEmail: '公司信箱' + (emailDomain.value ? ' (' + emailDomain.value + ')' : ''),
        webedit: '愛上新鮮後台',
        o2cInternal: 'O2C 內部帳號',
        o2cExternal: '員工購物後台',
        cms: 'CMS 帳號',
        barcode: 'Barcode 帳號',
        specialSoftware: '特殊軟體' + (softwareTags.value.length ? '（' + softwareTags.value.join('、') + '）' : ''),
        vpn: 'VPN 帳號',
        businessCard: '工作名片'
      };
      const selected = Object.keys(accounts).filter(k => accounts[k]).map(k => labels[k]);
      return selected.length ? selected.join('、') : '（無）';
    });

    function resetForm() {
      currentStep.value = 1;
      selectedDept.value = '';
      customDept.value = '';
      chineseName.value = '';
      englishName.value = '';
      phone.value = '';
      personalEmail.value = '';
      Object.keys(accounts).forEach(k => accounts[k] = false);
      emailDomain.value = '';
      softwareTags.value = [];
      newSoftwareTag.value = '';
      vpnPeriod.value = '';
      vpnPurpose.value = '';
    }

    return {
      currentStep, departments, selectedDept, customDept, selectDept, canGoStep2, finalDept,
      chineseName, englishName, phone, personalEmail, errors,
      onEnglishInput, validateAndGoStep3, pinyinConverting, convertToPinyin,
      accounts, emailDomain, emailDomainError, softwareTags, newSoftwareTag, vpnPeriod, vpnPurpose,
      addSoftwareTag, removeSoftwareTag,
      pdfGenerating, generatePdf,
      checkedItemsText, resetForm
    };
  }
};
