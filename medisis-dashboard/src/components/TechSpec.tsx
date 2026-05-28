/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Database, Server, Cpu, FileJson, Layers, Clipboard, Check } from 'lucide-react';

export default function TechSpec() {
  const [copiedSection, setCopiedSection] = useState<string | null>(null);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(label);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const sqlDDL = `-- MEDISIS Integrated Clinical Safety Database Schema DDL
-- For Kuwana-City Medical Center AI Safety Response System

-- 1. Patients Master (電子カルテ患者基本情報)
CREATE TABLE patients (
    patient_id VARCHAR(20) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    kana_name VARCHAR(100) NOT NULL,
    gender CHAR(1) CHECK (gender IN ('M', 'F')),
    birth_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Patient Allergies (患者アレルギー歴)
CREATE TABLE patient_allergies (
    id SERIAL PRIMARY KEY,
    patient_id VARCHAR(20) REFERENCES patients(patient_id) ON DELETE CASCADE,
    allergen_group VARCHAR(100) NOT NULL, -- e.g., 'ペニシリン系', '造影剤'
    reported_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Patient Diagnoses & Contraindications (患者既往歴・禁忌情報)
CREATE TABLE patient_clinical_contexts (
    id SERIAL PRIMARY KEY,
    patient_id VARCHAR(20) REFERENCES patients(patient_id) ON DELETE CASCADE,
    diagnosis_code VARCHAR(30),           -- ICD-10
    diagnosis_name VARCHAR(200) NOT NULL,    -- e.g., '急性心筋梗塞 (AMI)'
    is_active_acute BOOLEAN DEFAULT TRUE,
    contraindicated_drug_class VARCHAR(150), -- e.g., 'セフェム系抗生物質'
    registered_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Vital Signs Streams (リアルタイム・電子的バイタルサイン)
CREATE TABLE patient_vitals (
    vital_id BIGSERIAL PRIMARY KEY,
    patient_id VARCHAR(20) REFERENCES patients(patient_id) ON DELETE CASCADE,
    systolic_bp INT NOT NULL,                  -- 収縮期血圧 (mmHg)
    diastolic_bp INT NOT NULL,                 -- 拡張期血圧 (mmHg)
    pulse_rate INT NOT NULL,                   -- 脈拍数 (bpm)
    body_temp NUMERIC(3, 1) NOT NULL,          -- 体温 (℃)
    spo2 INT NOT NULL,                         -- 酸素飽和度 (%)
    consciousness_level VARCHAR(50) NOT NULL,  -- 意識スケール
    measured_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5. Current Active Prescriptions (現在有効な処方)
CREATE TABLE current_prescriptions (
    prescription_id VARCHAR(50) PRIMARY KEY,
    patient_id VARCHAR(20) REFERENCES patients(patient_id) ON DELETE CASCADE,
    drug_name VARCHAR(150) NOT NULL,
    generic_name VARCHAR(150) NOT NULL,         -- 成分単位での監査基準
    dosage VARCHAR(50) NOT NULL,
    route VARCHAR(50) NOT NULL,
    frequency VARCHAR(50) NOT NULL,
    prescribed_by VARCHAR(20) NOT NULL,
    prescribed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. AI Prescription Audit Logs (AI監査・判定ログ)
CREATE TABLE ai_audit_logs (
    audit_id SERIAL PRIMARY KEY,
    patient_id VARCHAR(20) REFERENCES patients(patient_id) ON DELETE CASCADE,
    target_drug_name VARCHAR(150) NOT NULL,
    target_generic_name VARCHAR(150) NOT NULL,
    risk_level VARCHAR(10) CHECK (risk_level IN ('SAFE', 'WARN', 'DANGER')),
    ai_verdict_title VARCHAR(200) NOT NULL,
    explanation TEXT NOT NULL,                  -- Explainable AI
    guideline_evidence TEXT,
    cross_reactive_substance VARCHAR(150),
    alternative_suggestions JSONB,              -- サジェストされた代替処方配列
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Clinician Override History (医師によるオーバーライド：Human-in-the-Loop)
CREATE TABLE clinician_overrides (
    override_id VARCHAR(50) PRIMARY KEY,
    patient_id VARCHAR(20) REFERENCES patients(patient_id) ON DELETE CASCADE,
    doctor_id VARCHAR(20) NOT NULL,
    doctor_name VARCHAR(100) NOT NULL,
    action_type VARCHAR(30) NOT NULL,           -- 'PRESCRIPTION', 'PATIENT_MATCH', etc.
    alert_title VARCHAR(150) NOT NULL,
    override_reason TEXT NOT NULL,              -- 必須入力
    override_details TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(20) DEFAULT 'PENDING_REVIEW' -- 'PENDING_REVIEW' or 'REVIEWED'
);

-- 8. Near-Miss Reports (ヒヤリ・ハットNLPダッシュボード)
CREATE TABLE near_miss_reports (
    report_id VARCHAR(50) PRIMARY KEY,
    reporter_name VARCHAR(100) NOT NULL,
    reporter_role VARCHAR(20) NOT NULL,
    department VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,                  -- 自由記述
    ai_severity VARCHAR(10),                    -- 'LOW', 'MEDIUM', 'HIGH'
    ai_category VARCHAR(100),                   -- NLPによるカテゴリー抽出
    ai_preventive_strategy TEXT,                -- 自律的再発防止
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 臨床分析インデックス
CREATE INDEX idx_vitals_patient ON patient_vitals(patient_id, measured_at DESC);
CREATE INDEX idx_audit_logs_risk ON ai_audit_logs(risk_level);
CREATE INDEX idx_overrides_pending ON clinician_overrides(status);
`;

  const mermaidText = `graph TD
    %% レイヤー定義
    subgraph UIUX[Dashboard Layer - Apple Style SPA]
        A1[MEDISIS Dashboard UI]
        A2[Silent / Silent-Green mode]
        A3[Critical Override / DANGER View]
    end

    subgraph EdgeAI[Edge Computing Layer - Realtime Sensors]
        B1[Bedside Smart Cameras]
        B2[Facial Recognition Node]
        B3[Physical Electronic Locks]
    end

    subgraph AIService[AI Engine Layer - Clinical Inference]
        C1[Gemini 3.5-Flash Core]
        C2[NLP Zeroharm Log Classifier]
        C3[Intelligent Rx Auditor]
        C4[PACS Background ROI Highlight AI]
    end

    subgraph DataLayer[Secure Persistence Layer]
        D1[Unified Medical DB]
        D2[Electronic Health Records EHR]
        D3[Electronic Override & Audit Logs]
    end

    %% データフロー
    A1 <-->|REST API / State| C3
    B1 -->|Low Latency Video Feed| B2
    B2 -->|Match Status Check| B3
    B3 -->|Status Toggle Direct| A1
    C1 -->|Structure Generation| C3
    C1 -->|NLP Analysis| C2
    C4 -->|Compute ROI Coordinates| A1
    D2 <-->|Patient Context Sync| C3
    C3 -->|Write Audit Log| D3
    A3 -->|Compulsory Override Entry| D3
`;

  const apiSpecs = `// MEDISIS Core Safety API Specifications

1. [POST] /api/audit-prescription
   - 目的: 処方入力時に薬剤成分・患者喘息/心筋バイタル・アレルギー歴の統合交差監査を行い、ショックを防止。
   - リクエスト:
     {
       "patientId": "P001",
       "newPrescription": {
         "drugName": "ロセフィン静注用1g",
         "genericName": "セフトリアキソンナトリウム",
         "dosage": "1g",
         "route": "点滴静注",
         "frequency": "1日1回"
       }
     }
   - レスポンス: (JSON Schema 準拠)
     {
       "riskLevel": "DANGER" | "WARN" | "SAFE",
       "title": "致死的交差アレルギー反応の検知：セフェム系禁忌",
       "explanation": "セフトリアキソンは、ペニシリン系アレルギー患者に対して...",
       "guidelineEvidence": "日本化学療法学会 抗菌薬適正使用ガイドライン 2024",
       "crossReactiveSubstance": "ペニシリンアレルギー × セフトリアキソン",
       "alternativeSuggestions": [ "レボフロキサシン継続", "マクロライド系変更" ]
     }

2. [POST] /api/near-miss
   - 目的: 現場から出た自由記述レポートをNLP解析し、課題カテゴリや物理防止策を自動抽出。
   - リクエスト:
     {
       "reporterName": "高橋 看護師",
       "reporterRole": "NURSE",
       "department": "3F一般病棟",
       "description": "今井寛様のベッドサイドで..."
     }
   - レスポンス:
     {
       "id": "rep_123456",
       "dateTime": "2026-05-28T...",
       ...,
       "aiAnalysis": {
         "severity": "HIGH",
         "category": "患者同室誤認",
         "preventiveStrategy": "スマートカメラ顔認証エッジAIアラートの常時有効化"
       }
     }

3. [POST] /api/override
   - 目的: Human-in-the-Loop 制御のために、警告を強行した医療従事者の意図と署名をログ保存。
   - リクエスト:
     {
       "patientId": "P001",
       "patientName": "今井 寛",
       "userName": "救急医療部長 医師今井",
       "actionType": "PRESCRIPTION",
       "alertTitle": "セフェム系抗菌薬の交差アレルギー禁忌障害",
       "overrideReason": "感染症の重症化リスクが優位...",
       "details": "..."
     }
`;

  return (
    <div className="space-y-8 text-slate-800">
      {/* 統合導入部 */}
      <div className="border-l-4 border-brand-mint pl-4 py-1">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 font-display">AIインシデント対策センター [MEDISIS] 技術実装仕様</h2>
        <p className="text-xs text-slate-500 mt-1">
          桑名市総合医療センターにおける「過去の医療事故を契機とした、院内インシデント未然防止」を自律型・低負荷で統合的に支える現代的アーキテクチャ設計。
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 font-sans">
        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-brand-light-bg text-brand-mint rounded-lg">
              <Cpu className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-slate-905">AI & Edge Compute</h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            <strong>Gemini 3.5-Flash Core</strong>をバックエンドサーバーに配備し、電子カルテの文脈を反映した高解像度の交差監査と、ヒヤリ・ハット自由記述のNLP分析を実行。ベッドサイドではスマートカメラが生体認証を<strong>遅延ゼロ（エッジ処理）</strong>で処理。
          </p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-brand-light-bg text-brand-mint rounded-lg">
              <Server className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-slate-905">Micro Full-Stack</h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            フロントエンドは<strong>React 19 + Tailwind CSS</strong>で「超静音UI (Silent-Glass Design)」を徹底。バックエンドは<strong>Node.js Express</strong>で堅牢なセキュア通信ゲートウェイを構築。APIキー等の認証情報はサーバー側に秘匿。
          </p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-brand-light-bg text-brand-mint rounded-lg">
              <Database className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-slate-905">Safety Audit Storage</h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            安全性監査のために、オーバーライド強制突破履歴、AI監査理由証跡、検査・バイタル値を完全に統合する安全性担保リレーショナルDB設計。事後医療安全センターガバナンスと、毎月のチューニングに即応。
          </p>
        </div>
      </div>

      {/* アーキテクチャ図 */}
      <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-brand-mint" />
            <h3 className="font-semibold text-slate-900 font-display text-sm">1. システム全体結合アーキテクチャ</h3>
          </div>
          <button
            onClick={() => copyToClipboard(mermaidText, 'arch')}
            className="flex items-center gap-1.5 text-xs text-brand-mint hover:text-white bg-brand-light-bg hover:bg-brand-mint px-3 py-1.5 rounded-lg transition-all cursor-pointer font-semibold"
          >
            {copiedSection === 'arch' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                コピー完了
              </>
            ) : (
              <>
                <Clipboard className="w-3.5 h-3.5" />
                Mermaid記法をコピー
              </>
            )}
          </button>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          電子カルテ、エッジデバイス、および医療安全AIエンジンが物理・視覚レベルでミスを遮断する結合関係図です。
        </p>
        
        {/* Mermaid Text Box or rendered structure */}
        <div className="bg-slate-900 border border-slate-800 text-slate-300 p-5 rounded-2xl font-mono text-xs overflow-x-auto max-h-80 select-all shadow-inner">
          <pre>{mermaidText}</pre>
        </div>
      </div>

      {/* データベーススキーマ設計 */}
      <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-brand-mint" />
            <h3 className="font-semibold text-slate-900 font-display text-sm">2. 統合データベーススキーマ設計 (PostgreSQL / Clinician Spec DDL)</h3>
          </div>
          <button
            onClick={() => copyToClipboard(sqlDDL, 'ddl')}
            className="flex items-center gap-1.5 text-xs text-brand-mint hover:text-white bg-brand-light-bg hover:bg-brand-mint px-3 py-1.5 rounded-lg transition-all cursor-pointer font-semibold"
          >
            {copiedSection === 'ddl' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                コピー完了
              </>
            ) : (
              <>
                <Clipboard className="w-3.5 h-3.5" />
                DDLスキーマをコピー
              </>
            )}
          </button>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          成分レベルの監査を行うための「患者・服薬マスター」の紐付けと、医師の「オーバーライド（強制突破）理由監査ログ」を一貫管理する本質的スキーマ。
        </p>
        <div className="bg-slate-900 border border-slate-800 text-slate-100 p-5 rounded-2xl font-mono text-xs overflow-x-auto h-96 select-all shadow-inner">
          <pre>{sqlDDL}</pre>
        </div>
      </div>

      {/* APIエンドポイント定義 */}
      <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <FileJson className="w-5 h-5 text-brand-mint" />
            <h3 className="font-semibold text-slate-900 font-display text-sm">3. コア安全API設計仕様</h3>
          </div>
          <button
            onClick={() => copyToClipboard(apiSpecs, 'api')}
            className="flex items-center gap-1.5 text-xs text-brand-mint hover:text-white bg-brand-light-bg hover:bg-brand-mint px-3 py-1.5 rounded-lg transition-all cursor-pointer font-semibold"
          >
            {copiedSection === 'api' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                コピー完了
              </>
            ) : (
              <>
                <Clipboard className="w-3.5 h-3.5" />
                API設計をコピー
              </>
            )}
          </button>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          「処方監査」「ヒヤリ・ハット記述NLP」「意図的オーバーライド」を管理するためのAPIインターフェース。
        </p>
        <div className="bg-slate-900 border border-slate-800 text-emerald-450 p-5 rounded-2xl font-mono text-xs overflow-x-auto select-all shadow-inner">
          <pre className="text-slate-200">{apiSpecs}</pre>
        </div>
      </div>
    </div>
  );
}
