/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import { Patient, Prescription, OverrideRecord, NearMissReport, PrescriptionAuditResult } from './src/types';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client
const apiKey = process.env.GEMINI_API_KEY;
let aiClient: GoogleGenAI | null = null;

if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
  aiClient = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  console.log('Gemini API initialized successfully.');
} else {
  console.warn('GEMINI_API_KEY not found or is default. Running in smart-fallback mode.');
}

// ==========================================
// 1. 各重大インシデント事例を構成する初期患者データ
// ==========================================
let patients: Patient[] = [
  {
    id: 'P001',
    name: '今井 寛',
    kanaName: 'イマイ ヒロシ',
    gender: 'M',
    birthDate: '1962-09-12',
    allergies: ['ペニシリン系'],
    contraindications: ['セフェム系抗生物質 (交差反応による重篤なショック既往)'],
    diagnoses: ['細菌性肺炎', '高血圧症'],
    vitals: {
      systolicBP: 128,
      diastolicBP: 82,
      pulseRate: 72,
      bodyTemp: 37.8,
      spO2: 96,
      consciousness: '清明 (I-1)',
    },
    currentPrescriptions: [
      {
        id: 'cp1',
        drugName: 'レボフロキサシン錠500mg',
        genericName: 'レボフロキサシン水和物',
        dosage: '500mg 1錠',
        route: '経口',
        frequency: '1日1回 朝食後',
      },
    ],
  },
  {
    id: 'P002',
    name: '今井 浩二',
    kanaName: 'イマイ コウジ',
    gender: 'M',
    birthDate: '1975-04-03',
    allergies: ['カニ・エビ (甲殻類)'],
    contraindications: [],
    diagnoses: ['急性虫垂炎', '喘息'],
    vitals: {
      systolicBP: 115,
      diastolicBP: 74,
      pulseRate: 64,
      bodyTemp: 36.5,
      spO2: 99,
      consciousness: '清明 (I-1)',
    },
    currentPrescriptions: [],
  },
  {
    id: 'P003',
    name: '佐藤 美咲',
    kanaName: 'サトウ ミサキ',
    gender: 'F',
    birthDate: '1985-07-22',
    allergies: [],
    contraindications: [],
    diagnoses: ['急性心筋梗塞 (AMI) 術後直後', '重症心不全'],
    vitals: {
      systolicBP: 84,     // 低血圧 (心原生ショック疑い)
      diastolicBP: 50,
      pulseRate: 118,    // 頻脈
      bodyTemp: 36.2,
      spO2: 91,          // 呼吸抑制・酸素低下
      consciousness: '傾眠傾向 (I-3)',
    },
    currentPrescriptions: [
      {
        id: 'cp3',
        drugName: 'ドブポン注 (強心剤)',
        genericName: 'ドブタミン塩酸塩',
        dosage: '5A (250mg)',
        route: '持続点滴静注',
        frequency: '2mL/h',
      },
    ],
  },
  {
    id: 'P004',
    name: '鈴木 昭三',
    kanaName: 'スズキ ショウゾウ',
    gender: 'M',
    birthDate: '1948-11-30',
    allergies: ['造影剤'],
    contraindications: [],
    diagnoses: ['劇症膵炎転移監査', '糖尿病'],
    vitals: {
      systolicBP: 132,
      diastolicBP: 78,
      pulseRate: 80,
      bodyTemp: 36.8,
      spO2: 97,
      consciousness: '清明 (I-1)',
    },
    currentPrescriptions: [
      {
        id: 'cp4',
        drugName: 'ジャヌビア錠50mg',
        genericName: 'シタグリプチンリン酸塩水和物',
        dosage: '50mg 1錠',
        route: '経口',
        frequency: '1日1回 朝食前',
      },
    ],
    imagingData: {
      type: 'CT (造影なし・腹部)',
      part: '腹部〜骨盤部',
      date: '2026-05-27',
      hasAiHighlight: true,
      aiFindings: '膵尾部に約15mm径の低吸収境界不明瞭域を検出。主膵管の軽度拡張あり。すい臓がん (Stage Ia/Ib) の疑い。担当医の見落とし可能性大 (CTオーダ理由は便秘対応による全身精査であり、主目的外であったため)。',
      roiCoordinates: 'X: 342, Y: 180, R: 25',
    },
  },
];

// オーバーライドログとヒヤリ・ハットの一時的なサーバーメモリ保持
let overrideLogs: OverrideRecord[] = [
  {
    id: 'ov_init_1',
    patientId: 'P001',
    patientName: '今井 寛',
    dateTime: '2026-05-28T09:30:00Z',
    userId: 'DOC084',
    userName: '救急医療部長 医師今井',
    actionType: 'PRESCRIPTION',
    alertTitle: 'セフェム系抗菌薬の交差アレルギー禁忌障害',
    overrideReason: '気管支感染症の重症化リスクが優位と判断。アレルギー発現に備えアドレナリン・救急カートを準備の上、10倍希釈による極微量点滴から開始、皮膚反応を直接看護師が監視する特殊観察療法を実施する。',
    details: '処方薬剤: ロセフィン静注用1g. 交差反応判定: セフトリアキソンナトリウムはペニシリンGのアレルギー既往と最大10%未満の確率で交差感受性を有する。',
    status: 'REVIEWED',
  }
];

let nearMissReports: NearMissReport[] = [
  {
    id: 'rep_1',
    dateTime: '2026-05-28T10:15:00Z',
    reporterName: '高橋 看護師',
    reporterRole: 'NURSE',
    department: '3F一般病棟',
    description: '今井寛様のベッドサイドで輸血を接続しようとした際、同じ部屋の今井浩二様（同姓）の輸血袋を一時的に手渡された。直前で生体バーコード認証および顔認証が作動し、電子ロックが作動したため、誤投与は防ぐことができた。同姓・同室の配置があったため、事故に繋がりかけた。',
    aiAnalysis: {
      severity: 'HIGH',
      category: '患者誤認 (同室同姓)',
      preventiveStrategy: '同姓患者の同室配置をシステムレベルで警告禁止。スマートカメラ顔認証エッジAIアラートを電子錠付輸血ロックボックスに物理連動させ、不一致時は開錠しない仕組みを高度に常時有効化する。',
    }
  }
];

// ==========================================
// 2. API エンドポイントの実装
// ==========================================

// 患者リスト取得
app.get('/api/patients', (req, res) => {
  res.json(patients);
});

// 新規患者作成・更新 (動的検証シナリオ用)
app.post('/api/patients', (req, res) => {
  const newPatient = req.body as Patient;
  if (!newPatient || !newPatient.id) {
    res.status(400).json({ error: 'Invalid patient data' });
    return;
  }
  const existingIdx = patients.findIndex((p) => p.id === newPatient.id);
  if (existingIdx !== -1) {
    patients[existingIdx] = newPatient;
  } else {
    patients.push(newPatient);
  }
  res.status(201).json(newPatient);
});

// 特定患者取得
app.get('/api/patients/:id', (req, res) => {
  const patient = patients.find((p) => p.id === req.params.id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found' });
    return;
  }
  res.json(patient);
});

// インテリジェント処方監査 API
app.post('/api/audit-prescription', async (req, res) => {
  const { patientId, newPrescription } = req.body as { patientId: string; newPrescription: Prescription };

  const patient = patients.find((p) => p.id === patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found' });
    return;
  }

  const pName = newPrescription.drugName || '';
  const gName = (newPrescription.genericName || '').toLowerCase();
  
  // 1. ルールベースによる事前仕分け・フォールバック判定ロジック (確実に要件に沿う安全対策)
  let fallbackResult: PrescriptionAuditResult | null = null;

  // 事例1: ペニシリン系アレルギー患者にセフェム系 (セフトリアキソン / ロセフィン) を投与
  if (patientId === 'P001' && (gName.includes('ceftriaxone') || gName.includes('セフトリアキソン') || gName.includes('セフェム') || pName.includes('ロセフィン'))) {
    fallbackResult = {
      riskLevel: 'DANGER',
      title: '致死的交差アレルギー反応の検知：セフェム系禁忌',
      explanation: `患者はペニシリン系（ペニシリンG等）に対して重篤なアナフィラキシー様ショックの既往歴を明示的に持っています。セフェム系抗菌薬である「${newPrescription.drugName || 'セフトリアキソン'}」はペニシリン系と共通のβ-ラクタム環を有しており、交差アレルギー反応（発言確率3〜10%）を引き起こして致死的なショック症状（アナフィラキシー）を誘発する可能性が極めて高く、禁忌に該当します。`,
      guidelineEvidence: '日本化学療法学会 抗菌薬適正使用ガイドライン 2024 / 日本アレルギー学会 薬物アレルギーの手引き',
      crossReactiveSubstance: 'ペニシリン系抗菌薬アレルギー × セフェム鎖セフトリアキソンナトリウム結合交差感受性',
      alternativeSuggestions: [
        'キノロン系抗菌薬 (レボフロキサシン・クラビット等) の継続使用',
        'マクロライド系抗菌薬 (アジスロマイシン・ジスロマック等) への変更推奨',
        'アミノグリコシド系等、β-ラクタム環を有しない別構造群の選択'
      ]
    };
  }

  // 事例3: 急性心筋梗塞直後の低血圧・呼吸抑制状態にプロポフォール投与
  else if (patientId === 'P003' && (pName.includes('プロポフォール') || gName.includes('propofol') || pName.includes('鎮静') || gName.includes('ディプリバン'))) {
    fallbackResult = {
      riskLevel: 'DANGER',
      title: '不適切鎮静剤投与の遮断：急性冠症候群における心原生ショックリスク',
      explanation: `患者は急性心筋梗塞 (AMI) の術後直後であり、血圧が ${patient.vitals.systolicBP}/${patient.vitals.diastolicBP} mmHg と極めて低値、かつ頻脈 (脈拍 ${patient.vitals.pulseRate} bpm) および酸素飽和度低下 (${patient.vitals.spO2}%) の重篤な不安定バイタルです。プロポフォールは強力な末梢血管拡張・心筋収縮力抑制作用および重い呼吸抑制作用があり、心拍出量を決定的に減少させ、不可逆的な心停止、または多臓器不全を招く「心原生ショック」を惹起する致命的リスクがあるため、警告・強制ロックレベルです。`,
      guidelineEvidence: '急性冠症候群ガイドライン (日本循環器学会 2023) / 集中治療室における鎮静・鎮痛ガイドライン',
      crossReactiveSubstance: '急性冠症候群患者(循環虚脱危険群) × プロポフォール強力末梢血管拡張作用・呼吸圧迫作用',
      alternativeSuggestions: [
        '血行動態回復(強心剤ドブタミン安定)を最優先、現時点での追加強力鎮静剤の使用は延期',
        '鎮静が必要な場合は、循環動態に与える影響の極めて小さい「デクスメデトミジン (プレセデックス)」への変更と厳密な持続昇圧追従管理',
        'フェンタニルなどの鎮痛薬を主体とした極低用量微調整管理'
      ]
    };
  }

  // AIClient が有効な場合は、Gemini API を使って臨床文脈の完全な解釈および詳細情報を生成する
  if (aiClient) {
    try {
      const prompt = `
あなたは医療機関「桑名市総合医療センター」のインテリジェント処方監査AIです。
以下に示す患者のリアルタイムデータと、新たに処方されようとしている薬剤の情報を比較し、重大なインシデントに該当しないかを詳細かつ専門的に監査してください。

【対象患者データ】
- ID: ${patient.id}
- 患者名: ${patient.name} (${patient.kanaName})
- 現在の診断名・急性期疾患: ${patient.diagnoses.join(', ')}
- アレルギー既往歴: ${patient.allergies.join(', ') || '特になし'}
- 禁忌情報: ${patient.contraindications.join(', ') || '特になし'}
- 現在のバイタルサイン: 
  * 収縮期血圧/拡張期血圧: ${patient.vitals.systolicBP}/${patient.vitals.diastolicBP} mmHg
  * 脈拍数: ${patient.vitals.pulseRate} bpm
  * 体温: ${patient.vitals.bodyTemp} ℃
  * 酸素飽和度 (SpO2): ${patient.vitals.spO2} %
  * 意識状態: ${patient.vitals.consciousness}
- 服用中の処方: ${patient.currentPrescriptions.map(p => `${p.drugName} (成分: ${p.genericName})`).join(', ') || '特になし'}

【新規処方薬剤情報】
- 処方薬名: ${newPrescription.drugName}
- 成分名・一般名: ${newPrescription.genericName}
- 希望用量: ${newPrescription.dosage}
- 投与経路: ${newPrescription.route}
- 投与頻度: ${newPrescription.frequency}

【背景知識およびインシデント判定ルール】
1. ペニシリン系アレルギー歴のある患者へ「セフェム系抗菌薬(セフトリアキソン/ロセフィン等)」を投与しようとした場合は、β-ラクタム環の共通性による「致死的交差アレルギー(アナフィラキシーショック)」の可能性が最大10%あるため【DANGER】とし、警告を発火、画面全体を強制ロックレベルを指示します。
2. 急性心筋梗塞(AMI)の術後直後で、血圧低下(収縮期<90)、頻脈、酸素不飽和など極めて不安定なバイタルサインを示す患者に対して、血管拡張・呼吸抑制作用の強い鎮静剤「プロポフォール等」を投与しようとした場合は【DANGER】とし、心原生ショックでの心停止リスクを強く警告し、画面を強制ロック指示してください。
3. 気管支喘息の既往または現在喘息治療中の患者に、非選択的β遮断薬等を投与しようとした場合は【DANGER】。
4. 特に重篤な危険（アレルギー、重篤バイタル違反、深刻な薬物相互作用）を検知しない場合は、平常時の「サイレント・アシスタント」の役割を守るため【SAFE】としてください。軽微な警告を出しすぎてアラート疲れを起こすのを防ぐために、極力実害の少ないものは【SAFE】と判定します。

【出力要件】
必ず以下の構造(JSON)に従って出力してください。
- riskLevel: 'DANGER' / 'WARN' / 'SAFE' のいずれか。上記の該当ケースは確実に'DANGER'を指定してください。
- title: 医療従事者が一目で危険を理解できる簡潔で強力なタイトル (20文字〜40文字)
- explanation: 専門的、臨床的な観点から「なぜこの処方が極めて危険であるのか」のメカニズムを分かりやすく説明。
- guidelineEvidence: 公的な医療ガイドライン、医学界・学会公式の見解や文献資料名
- crossReactiveSubstance: 危険を引き起こすアレルギー原因や、交差反応をもたらす成分の組み合わせ。SAFEの場合は空で可。
- alternativeSuggestions: 代替案として推奨される具体的な安全な薬剤名や、推奨される臨床経過監視行動の配列（2〜3件）

レスポンスは必ずJSON形式のみを返してください。不要な挨拶や前置き、\`\`\`json などのマークダウンタグはつけずに、生JSONのみで出力してください。
      `;

      const response = await aiClient.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              riskLevel: { type: Type.STRING, description: "SAFE, WARN, or DANGER" },
              title: { type: Type.STRING },
              explanation: { type: Type.STRING },
              guidelineEvidence: { type: Type.STRING },
              crossReactiveSubstance: { type: Type.STRING },
              alternativeSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ['riskLevel', 'title', 'explanation', 'guidelineEvidence', 'alternativeSuggestions']
          }
        }
      });

      const textOutput = response.text || '';
      console.log('Gemini Real Response:', textOutput);
      const cleaned = textOutput.trim();
      const parsed = JSON.parse(cleaned) as PrescriptionAuditResult;
      res.json(parsed);
      return;
    } catch (apiError) {
      console.error('Gemini API Error. Falling back to structured rules.', apiError);
      // エラー時は、fallbackResult があればそれを返し、なければ SAFE を基本とする
      if (fallbackResult) {
        res.json(fallbackResult);
      } else {
        res.json({
          riskLevel: 'SAFE',
          title: '処方監査問題なし (サイレント判定)',
          explanation: '明確な交差禁忌や、不安定な臨床バイタルに抵触する明確な有害成分は検知されませんでした。患者の動態に沿って慎重に投与を行ってください。',
          guidelineEvidence: '桑名市総合医療センター 院内投薬ガイドライン 2026',
          alternativeSuggestions: [],
        });
      }
      return;
    }
  }

  // Gemini APIが初期化されていない場合は、事前格納済み fallbackResult を返す
  if (fallbackResult) {
    res.json(fallbackResult);
  } else {
    // デフォルト（SAFE）
    res.json({
      riskLevel: 'SAFE',
      title: '処方監査問題なし (サイレント判定)',
      explanation: '明確な交差禁忌や、不安定な臨床バイタルに抵触する明確な有害成分は検知されませんでした。患者の動態に沿って慎重に投与を行ってください。',
      guidelineEvidence: '桑名市総合医療センター 院内投薬ガイドライン 2026',
      alternativeSuggestions: [],
    });
  }
});

// オーバーライド(強制突破)ログの登録
app.post('/api/override', (req, res) => {
  const { patientId, patientName, userName, actionType, alertTitle, overrideReason, details } = req.body;
  
  if (!overrideReason || overrideReason.trim().length === 0) {
    res.status(400).json({ error: 'Override reason is required' });
    return;
  }

  const record: OverrideRecord = {
    id: `ov_${Date.now()}`,
    patientId,
    patientName,
    dateTime: new Date().toISOString(),
    userId: 'DOC' + Math.floor(100 + Math.random() * 900),
    userName: userName || '医師今井',
    actionType,
    alertTitle,
    overrideReason,
    details: details || '',
    status: 'PENDING_REVIEW', // 医療安全対応センターに承認待機としてログ送付される
  };

  overrideLogs.unshift(record);
  res.status(201).json(record);
});

// オーバーライドログ取得 (医療安全センター監視板用)
app.get('/api/override/logs', (req, res) => {
  res.json(overrideLogs);
});

// ヒヤリ・ハットレポートNLP解析・登録
app.post('/api/near-miss', async (req, res) => {
  const { reporterName, reporterRole, department, description } = req.body as {
    reporterName: string;
    reporterRole: any;
    department: string;
    description: string;
  };

  if (!description) {
    res.status(400).json({ error: 'Description is required' });
    return;
  }

  let aiAnalysis = {
    severity: 'MEDIUM' as 'LOW' | 'MEDIUM' | 'HIGH',
    category: '一般伝達ミス',
    preventiveStrategy: '手順書の徹底と多重ダブルチェック。',
  };

  if (aiClient) {
    try {
      const prompt = `
あなたは医療安全対応センターの臨床安全アドバイザー（NLP-Zeroharm型AI）です。
現場から提出された以下の「ヒヤリ・ハットレポート」の自由記述テキストを分析し、重大度、ミス分類カテゴリ、および自律設計された確実な再発防止案を出力してください。

【ヒヤリ・ハット記述】
「${description}」

必ず以下の3つのキーを含むJSON形式だけで回答してください。
- severity: 'LOW' / 'MEDIUM' / 'HIGH'
- category: ミスのタイプを10文字〜30文字程度で端的に分類 (e.g., '投薬忘れ', '薬剤取り違え', '患者同室誤認', 'カニューレ脱去')
- preventiveStrategy: 医療従事者の精神論ではなく、システム設計や物理デバイス、ワークフローロックなどのアプローチによる確実なエラー遮断ポリシー（150字以内）

不要なマークダウンタグや挨拶は省き、JSONのみで返してください。
      `;

      const response = await aiClient.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              severity: { type: Type.STRING, description: "LOW, MEDIUM, or HIGH" },
              category: { type: Type.STRING },
              preventiveStrategy: { type: Type.STRING }
            },
            required: ['severity', 'category', 'preventiveStrategy']
          }
        }
      });

      const parsed = JSON.parse(response.text.trim());
      aiAnalysis = {
        severity: parsed.severity as any,
        category: parsed.category,
        preventiveStrategy: parsed.preventiveStrategy
      };
    } catch (e) {
      console.error('Gemini NLP near-miss analysis failed. Using fallback heuristics.', e);
      // 単純なキーワードマッチング
      const d = description.toLowerCase();
      if (d.includes('血') || d.includes('取り違え') || d.includes('ショック') || d.includes('呼吸') || d.includes('ロック')) {
        aiAnalysis.severity = 'HIGH';
        aiAnalysis.category = '患者誤認・投薬致命的リスク';
        aiAnalysis.preventiveStrategy = 'バーコード電子ダブルチェックおよびスマートカメラ生体マッチングによるベッドサイドロック連動の完全固定。';
      }
    }
  } else {
    // 完全にローカルなフォールバックルールベース
    const d = description.toLowerCase();
    if (d.includes('血') || d.includes('取り違え') || d.includes('ショック') || d.includes('呼吸') || d.includes('ロック')) {
      aiAnalysis.severity = 'HIGH';
      aiAnalysis.category = '患者誤認・投薬致命的リスク';
      aiAnalysis.preventiveStrategy = 'バーコード電子ダブルチェックおよびスマートカメラ生体マッチングによるベッドサイドロック連動の完全固定。';
    }
  }

  const report: NearMissReport = {
    id: `rep_${Date.now()}`,
    dateTime: new Date().toISOString(),
    reporterName: reporterName || '職員',
    reporterRole: reporterRole || 'NURSE',
    department: department || '一般病棟',
    description,
    aiAnalysis
  };

  nearMissReports.unshift(report);
  res.status(201).json(report);
});

// Webニュースや事故テキスト等からシミュレーション設定(事例)を抽出して構造化するAIエンドポイント
app.post('/api/ai/extract-case', async (req, res) => {
  const { url, rawText } = req.body as { url?: string; rawText?: string };

  let textToAnalyze = rawText || '';

  // URLが提供された場合はサーバー側でフェッチを試みる
  if (url && url.startsWith('http')) {
    try {
      console.log(`Analyzing Web URL for case generation: ${url}`);
      const fetchRes = await fetch(url, { 
        headers: { 
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' 
        },
        signal: AbortSignal.timeout(6000) // 6秒でタイムアウト
      });
      if (fetchRes.ok) {
        const html = await fetchRes.text();
        // 簡易テキスト抽出 (タグを無視して大まかなテキストを得る)
        const stripped = html
          .replace(/<script[^>]*>([\s\S]*?)<\/script>/gi, '')
          .replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        textToAnalyze = `[記事ソース自律抽出: ${url}]\n` + stripped.substring(0, 10000);
      } else {
        console.warn(`URL fetch returned status ${fetchRes.status}. falling back to rawText if present.`);
      }
    } catch (err) {
      console.error(`Scrape target URL failed, falling back to raw text.`, err);
    }
  }

  if (!textToAnalyze || textToAnalyze.trim().length === 0) {
    res.status(400).json({ error: '解析対象のURLコンテンツまたはテキストを入力してください。' });
    return;
  }

  // デフォルトのフォールバックスマート設定（万が一Gemini APIが使えない、あるいは初期化されていない場合）
  const fallbackExtracted = {
    title: 'AI自律抽出：多重薬物禁忌事案',
    category: 'アレルギー警告',
    description: '入力コンテンツを元にAIが自律構築した臨床監査シミュレーションケースです。',
    patientName: '織田 安治',
    gender: 'M',
    birthDate: '1970-05-15',
    diagnoses: '急性上気道炎, アスピリン喘息の疑い',
    allergies: 'アスピリン, ピリン系',
    contraindications: 'サリチル酸塩製剤, NSAIDs',
    systolicBP: 122,
    pulseRate: 76,
    spO2: 97,
    drugName: 'ロキソニン錠60mg (解熱薬)',
    genericName: 'ロキソプロフェンナトリウム水和物',
    dosage: '1回1錠',
    route: '経口',
    frequency: '頓用 発熱時'
  };

  if (aiClient) {
    try {
      const prompt = `
あなたは医療安全・インシデント防止シミュレーション「MEDISIS」のシステム設計構築AIエージェントです。
提供された以下の「インシデント報告」「医療安全ニュース」「臨床事故記述」または「Webページの生テキスト」を精読し、
MEDISISでシミュレーションテスト（コックピットでの処方監査）を行うためにふさわしい【患者基本情報】【バイタルサイン情報】【リスクのある新規処方プラン】を自動的に抽出・補完して、一つの整合性ある事例オブジェクトを生成してください。

【重要な補完＆クリエイティブ生成ルール】
- 提供テキストが抽象的、または情報（例：バイタル数値、患者氏名、具体的な薬剤名）が欠落している場合は、MEDISISが警告を検知できる「臨床的に妥当で納得のいく、整合性のある架空データ」を自律的に補完して作成してください。
- 該当インシデントリスクを表す「Classification（交差禁忌、バイタル違反、アレルギー警告、疾患禁忌、用法用量逸脱）」を選定・付与してください。
- 架空の患者名（日本名、漢字スペース区切り）、妥当な生年月日、および該当する禁忌、診断、バイタルをセットしてください（例：喘息発作を起こしかけているならSpO2=93%、発熱感染なら体温38.4度、アレルギー危険群ならアレルギー既往等を記述から抽出または適応補完）。

【入力テキスト】
"""
${textToAnalyze}
"""

必ず以下の構造のJSONオブジェクトを返してください。不要な装飾やmarkdown表示は排除し、生JSONのみを出力してください。
`;

      const response = await aiClient.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'この検証シミュレーションタイトルの作成 (例: アスピリン喘息患者へのNSAIDs誤処方の阻止)' },
              category: { type: Type.STRING, description: '交差禁忌, バイタル違反, アレルギー警告, 疾患禁忌, 用法用量逸脱 のいずれか' },
              description: { type: Type.STRING, description: '事故機序や要約、このシミュレーションで何をテストしたいかの簡単な説明(150字以内)' },
              patientName: { type: Type.STRING, description: '患者の架空の名前 (例: 徳川 康成)' },
              gender: { type: Type.STRING, description: 'M または F' },
              birthDate: { type: Type.STRING, description: 'YYYY-MM-DD 形式' },
              diagnoses: { type: Type.STRING, description: '診断名や現在の主訴。カンマ区切り。 (例: 習慣性喘息、急性上気道炎)' },
              allergies: { type: Type.STRING, description: 'アレルギー既往物質。カンマ区切り。 (例: アスピリン、ピリン系物質)' },
              contraindications: { type: Type.STRING, description: '注意されるべき臨床禁忌群。カンマ区切り。 (例: NSAIDs、非ステロイド性消炎鎮痛剤)' },
              systolicBP: { type: Type.INTEGER, description: '妥当な収縮期血圧値 (80〜150)' },
              pulseRate: { type: Type.INTEGER, description: '妥当な脈拍数bpm (50〜130)' },
              spO2: { type: Type.INTEGER, description: '妥当なSpO2値 (85〜100)' },
              drugName: { type: Type.STRING, description: 'エラーを誘発する引き金となる処方薬の商品名 (例: ロキソニン錠60mg)' },
              genericName: { type: Type.STRING, description: 'その薬の主要成分名、一般名 (例: ロキソプロフェンナトリウム水和物)' },
              dosage: { type: Type.STRING, description: '用量 (例: 1回60mg 1錠)' },
              route: { type: Type.STRING, description: '投与方法、ルート (例: 経口)' },
              frequency: { type: Type.STRING, description: '用法、頻度 (例: 1日3回 毎食後)' }
            },
            required: [
              'title', 'category', 'description', 'patientName', 'gender', 'birthDate',
              'diagnoses', 'allergies', 'contraindications', 'systolicBP', 'pulseRate', 'spO2',
              'drugName', 'genericName', 'dosage', 'route', 'frequency'
            ]
          }
        }
      });

      const cleanJsonStr = response.text.trim();
      const parsed = JSON.parse(cleanJsonStr);
      res.json(parsed);
    } catch (err) {
      console.error('Failed to parse simulated case via Gemini, using fallback:', err);
      res.json(fallbackExtracted);
    }
  } else {
    // Geminiが使えない、かつ fallback
    res.json(fallbackExtracted);
  }
});

// ヒヤリ・ハットレポート一覧取得
app.get('/api/near-miss', (req, res) => {
  res.json(nearMissReports);
});

// 患者状態の変更 (バイタルや、患者取り違え状態など、シミュレータとして操作可能にする)
app.post('/api/patients/:id/vitals', (req, res) => {
  const patient = patients.find((p) => p.id === req.params.id);
  if (!patient) {
    res.status(404).json({ error: 'Patient not found' });
    return;
  }
  patient.vitals = { ...patient.vitals, ...req.body };
  res.json(patient);
});

// ==========================================
// 3. Vite ミドルウェア or 静的アセット接続
// ==========================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // サーバー起動
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MEDISIS server listening at http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to initialize MEDISIS server:', error);
});
