/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// 臨床情報・患者タイプ
export interface VitalSigns {
  systolicBP: number; // 収縮期血圧 (mmHg)
  diastolicBP: number; // 拡張期血圧 (mmHg)
  pulseRate: number;   // 脈拍数 (bpm)
  bodyTemp: number;    // 体温 (℃)
  spO2: number;        // 酸素飽和度 (%)
  consciousness: string; // 意識レベル (JCS/GCS)
}

export interface Prescription {
  id: string;
  drugName: string;      // 商品名 (e.g., ロセフィン静注用)
  genericName: string;   // 成分名・一般名 (e.g., セフトリアキソンナトリウム)
  dosage: string;        // 用量 (e.g., 1g)
  route: string;         // 投与経路 (e.g., 点滴静注)
  frequency: string;     // 頻度 (e.g., 1日1回)
}

export interface Patient {
  id: string;
  name: string;
  kanaName: string;
  gender: 'M' | 'F';
  birthDate: string;
  allergies: string[];     // アレルギー歴 (成分・薬剤グループ名 e.g., 「ペニシリン系」)
  contraindications: string[]; // 禁忌情報
  diagnoses: string[];     // 現在の診断名・急性期疾患 (e.g., 「急性心筋梗塞」)
  vitals: VitalSigns;
  currentPrescriptions: Prescription[];
  imagingData?: {         // PACS画像診断情報
    type: string;          // CT, MRI, etc.
    part: string;          // 腹部, 脳, etc.
    date: string;
    hasAiHighlight: boolean;
    aiFindings: string;    // AI所見
    roiCoordinates?: string; // 糖代謝物・異常影ROI座標
  };
}

// 処方監査関連
export interface PrescriptionAuditRequest {
  patientId: string;
  newPrescription: Prescription;
}

export interface PrescriptionAuditResult {
  riskLevel: 'SAFE' | 'WARN' | 'DANGER';
  title: string;
  explanation: string;       // 判定理由 (Explainable AI: XAI)
  guidelineEvidence: string; // 根拠となるガイドライン、文献
  crossReactiveSubstance?: string; // 交差反応を引き起こすアレルギー・成分
  alternativeSuggestions: string[]; // 安全な代替処方案サジェスト
}

// オーバーライド(強制突破)履歴
export interface OverrideRecord {
  id: string;
  patientId: string;
  patientName: string;
  dateTime: string;
  userId: string;
  userName: string;
  actionType: 'PRESCRIPTION' | 'PATIENT_MATCH' | 'SEDATIVE' | 'CT_VIEW';
  alertTitle: string;
  overrideReason: string;
  details: string;
  status: 'PENDING_REVIEW' | 'REVIEWED'; // 医療安全対応センターでのレビュー状況
}

// ヒヤリ・ハット・インシデントレポート (Zeroharm)
export interface NearMissReport {
  id: string;
  dateTime: string;
  reporterName: string;
  reporterRole: 'DOCTOR' | 'NURSE' | 'PHARMACIST' | 'THERAPIST' | 'OTHER';
  department: string;
  description: string;                  // 自由記述テキスト
  aiAnalysis?: {
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    category: string;                   // 誤薬、誤認、機器、伝達ミスなど
    preventiveStrategy: string;        // AIが提案する再発防止策
  };
}
