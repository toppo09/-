/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Shield,
  Activity,
  AlertTriangle,
  FileText,
  User,
  CheckCircle,
  XCircle,
  Eye,
  Camera,
  Database,
  Lock,
  Unlock,
  Settings,
  Clock,
  ExternalLink,
  ChevronRight,
  TrendingDown,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Patient, Prescription, OverrideRecord, NearMissReport, PrescriptionAuditResult } from './types';
import TechSpec from './components/TechSpec';

export default function App() {
  // ユーザーが動的に定義できるカスタム事例の型定義
  interface CustomCase {
    id: number;
    title: string;
    category: string;
    description: string;
    patientId: string;
    patientName: string;
    gender: 'M' | 'F';
    birthDate: string;
    allergies: string[];
    contraindications: string[];
    diagnoses: string[];
    vitals: {
      systolicBP: number;
      diastolicBP: number;
      pulseRate: number;
      bodyTemp: number;
      spO2: number;
      consciousness: string;
    };
    drugInput: {
      drugName: string;
      genericName: string;
      dosage: string;
      route: string;
      frequency: string;
    };
  }

  // 状態管理
  const [patients, setPatients] = useState<Patient[]>([]);
  const [overrideLogs, setOverrideLogs] = useState<OverrideRecord[]>([]);
  const [nearMissReports, setNearMissReports] = useState<NearMissReport[]>([]);
  const [customCases, setCustomCases] = useState<CustomCase[]>([]);
  const [showAddCaseForm, setShowAddCaseForm] = useState<boolean>(false);
  
  // 新規追加事例の入力ステート
  const [newCaseInput, setNewCaseInput] = useState({
    title: '',
    category: '交差禁忌',
    description: '',
    patientName: '織田 信治',
    gender: 'M' as 'M' | 'F',
    birthDate: '1972-10-15',
    diagnoses: '習慣性喘息, 気管支痙攣',
    allergies: 'アスピリン',
    contraindications: 'NSAIDs (ロキソプロフェンナトリウム等)',
    systolicBP: 122,
    diastolicBP: 78,
    pulseRate: 82,
    bodyTemp: 36.6,
    spO2: 97,
    consciousness: '清明 (I-1)',
    drugName: 'ロキソニン錠60mg (頭痛改善)',
    genericName: 'ロキソプロフェンナトリウム水和物 (Loxoprofen)',
    dosage: '60mg 1錠',
    route: '経口',
    frequency: '1日3回 疼痛時'
  });

  // Webスクレイピング・AI事例抽出用ステート
  const [aiExtractUrl, setAiExtractUrl] = useState<string>('');
  const [aiExtractText, setAiExtractText] = useState<string>('');
  const [isAiExtracting, setIsAiExtracting] = useState<boolean>(false);
  
  // 現在選択されている機能タブ (dashboard: 臨床医療安全コックピット, zeroharm: NLPヒヤリ・ハット, logs: 安全対策センター監査監視, techspec: 統合技術設計仕様)
  const [activeTab, setActiveTab] = useState<'dashboard' | 'zeroharm' | 'logs' | 'techspec'>('dashboard');
  
  // 現在フォーカスしているシミュレーション事例 (Case 1〜4, 5以上はカスタム事例)
  const [activeCase, setActiveCase] = useState<number>(1);
  
  // 臨床コックピット内のローカル状態
  const [selectedPatientId, setSelectedPatientId] = useState<string>('P001');
  const [newDrugInput, setNewDrugInput] = useState({ drugName: '', genericName: '', dosage: '', route: '', frequency: '' });
  const [auditResult, setAuditResult] = useState<PrescriptionAuditResult | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  
  // クリティカルアラートと物理強制ロックの状態
  const [criticalLock, setCriticalLock] = useState<boolean>(false);
  const [overrideModalOpen, setOverrideModalOpen] = useState<boolean>(false);
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [doctorNameInput, setDoctorNameInput] = useState<string>('今井 寛 (救急医療医)');
  
  // ケース2 (患者同姓・同室取り違え) 状態
  const [cameraScanMode, setCameraScanMode] = useState<'UNSCAN' | 'MISMATCH' | 'MATCH'>('UNSCAN');
  const [case2PhysicalLock, setCase2PhysicalLock] = useState<boolean>(true);
  
  // 新しい「ヒヤリ・ハット」レポート入力状態
  const [nearMissInput, setNearMissInput] = useState({
    reporterName: '',
    reporterRole: 'NURSE' as 'DOCTOR' | 'NURSE' | 'PHARMACIST' | 'THERAPIST' | 'OTHER',
    department: '',
    description: ''
  });
  const [isAnalyzingNearMiss, setIsAnalyzingNearMiss] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // データ初期ロード
  useEffect(() => {
    // ローカルストレージからカスタム事例をロード
    const saved = localStorage.getItem('medisis_custom_cases');
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as CustomCase[];
        setCustomCases(parsed);
      } catch (e) {
        console.error('Failed to load custom cases from localStorage', e);
      }
    }
    
    fetchPatients();
    fetchOverrideLogs();
    fetchNearMissReports();
  }, []);

  const fetchPatients = async () => {
    try {
      const res = await fetch('/api/patients');
      const data = await res.json();
      
      // ローカル側のカスタム事例の仮想患者データも結合する
      const saved = localStorage.getItem('medisis_custom_cases');
      let merged: Patient[] = [...data];
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as CustomCase[];
          parsed.forEach((cc: CustomCase) => {
            if (!merged.find(p => p.id === cc.patientId)) {
              merged.push({
                id: cc.patientId,
                name: cc.patientName,
                kanaName: cc.patientName.replace(/\s/g, '') + ' (カスタム・シナリオ用)',
                gender: cc.gender,
                birthDate: cc.birthDate,
                allergies: cc.allergies,
                contraindications: cc.contraindications,
                diagnoses: cc.diagnoses,
                vitals: cc.vitals,
                currentPrescriptions: []
              });
            }
          });
        } catch (e) {}
      }
      setPatients(merged);
    } catch (e) {
      console.error('Failed to fetch patients', e);
    }
  };

  const fetchOverrideLogs = async () => {
    try {
      const res = await fetch('/api/override/logs');
      const data = await res.json();
      setOverrideLogs(data);
    } catch (e) {
      console.error('Failed to fetch override logs', e);
    }
  };

  const fetchNearMissReports = async () => {
    try {
      const res = await fetch('/api/near-miss');
      const data = await res.json();
      setNearMissReports(data);
    } catch (e) {
      console.error('Failed to fetch near-miss reports', e);
    }
  };

  // シミュレーション事例のトグル変更
  const handleCaseChange = (caseNum: number) => {
    setActiveCase(caseNum);
    setAuditResult(null);
    setCriticalLock(false);
    setOverrideReason('');
    
    if (caseNum === 1) {
      setSelectedPatientId('P001');
      setNewDrugInput({
        drugName: 'ロセフィン静注用1g (抗菌薬)',
        genericName: 'セフトリアキソンナトリウム (Ceftriaxone)',
        dosage: '1g 1瓶',
        route: '点滴静注',
        frequency: '1日1回'
      });
    } else if (caseNum === 2) {
      setSelectedPatientId('P001'); // 同室同姓
      setCameraScanMode('UNSCAN');
      setCase2PhysicalLock(true);
    } else if (caseNum === 3) {
      setSelectedPatientId('P003'); // 佐藤美咲 (AMIバイタル崩れ)
      setNewDrugInput({
        drugName: 'プロポフォール注1%「ディプリバン」 (強力鎮静薬)',
        genericName: 'プロポフォール (Propofol)',
        dosage: '200mg/20mL',
        route: '持続静注',
        frequency: 'バイタル監視下で適宜持続注入'
      });
    } else if (caseNum === 4) {
      setSelectedPatientId('P004'); // 鈴木昭三 (CT見落とし)
    } else if (caseNum >= 5) {
      // カスタム事例のロード
      const saved = localStorage.getItem('medisis_custom_cases');
      if (saved) {
        try {
          const parsed = JSON.parse(saved) as CustomCase[];
          const targetCase = parsed.find(c => c.id === caseNum);
          if (targetCase) {
            setSelectedPatientId(targetCase.patientId);
            setNewDrugInput({
              drugName: targetCase.drugInput.drugName,
              genericName: targetCase.drugInput.genericName,
              dosage: targetCase.drugInput.dosage,
              route: targetCase.drugInput.route,
              frequency: targetCase.drugInput.frequency
            });
          }
        } catch (e) {
          console.error(e);
        }
      }
    }
  };

  // 事例1・3の処方監査実行ボタン
  const triggerRxAudit = async () => {
    setIsAuditing(true);
    setAuditResult(null);
    try {
      const res = await fetch('/api/audit-prescription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: selectedPatientId,
          newPrescription: newDrugInput
        })
      });
      const data: PrescriptionAuditResult = await res.json();
      setAuditResult(data);
      
      // DANGER(禁忌・致死的) の場合は、画面全体に警告を強制発火、フルロック
      if (data.riskLevel === 'DANGER') {
        setCriticalLock(true);
      }
    } catch (e) {
      console.error('Audit api error', e);
    } finally {
      setIsAuditing(false);
    }
  };

  // オーバーライド（強制突破）の登録・ロック解除
  const submitOverride = async () => {
    if (!overrideReason.trim()) {
      alert('医療安全上の観点から、強制突破（オーバーライド）には「医師の意向・理由の入力」が必須です。');
      return;
    }

    const currentPatient = patients.find(p => p.id === selectedPatientId);
    try {
      const res = await fetch('/api/override', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: selectedPatientId,
          patientName: currentPatient?.name || '不明な患者',
          userName: doctorNameInput,
          actionType: activeCase === 1 ? 'PRESCRIPTION' : 'SEDATIVE',
          alertTitle: auditResult?.title || '未定義アラート',
          overrideReason: overrideReason,
          details: `監査薬剤: ${newDrugInput.drugName} (成分: ${newDrugInput.genericName})。` +
                   `患者アレルギー: ${currentPatient?.allergies.join(', ') || 'なし'} / バイタル: ${currentPatient?.vitals.systolicBP}/${currentPatient?.vitals.diastolicBP} SpO2 ${currentPatient?.vitals.spO2}%`
        })
      });
      
      if (res.ok) {
        showToast('強制オーバーライドログが署名され、医療安全対応センターへ送信されました。物理ロックを一時的に解除します。');
        setCriticalLock(false);
        setOverrideModalOpen(false);
        fetchOverrideLogs(); // ログ一覧を即時更新
      }
    } catch (e) {
      console.error('Failed to post override', e);
    }
  };

  // ヒヤリ・ハットの送信・NLP自律解析
  const submitNearMiss = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nearMissInput.description.trim()) return;
    
    setIsAnalyzingNearMiss(true);
    try {
      const res = await fetch('/api/near-miss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nearMissInput)
      });
      
      if (res.ok) {
        showToast('ヒヤリ・ハットレポートが送信され、Zeroharm-AIが自律解析を行いました。');
        setNearMissInput({
          reporterName: '',
          reporterRole: 'NURSE',
          department: '',
          description: ''
        });
        fetchNearMissReports(); // リアルタイム反映
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsAnalyzingNearMiss(false);
    }
  };

  // 事例2（取り違えカメラ）シミュレーション
  const simulateCase2Scan = (mode: 'MISMATCH' | 'MATCH') => {
    setCameraScanMode(mode);
    if (mode === 'MISMATCH') {
      setCase2PhysicalLock(true);
    } else {
      setCase2PhysicalLock(false);
      // 自動バーコード・顔認証が100%合致した場合の、安全な自動介入解除
      showToast('生体認証（スマートカメラ・顔/血袋バーコード）が「今井 寛」様と一致。物理ロックを開錠しました。');
    }
  };

  // トースト表示ユーティリティ
  const showToast = (message: string) => {
    setSuccessToast(message);
    setTimeout(() => {
      setSuccessToast(null);
    }, 4500);
  };

  // 新規検証事例をマスター（localStorage & EHR synchronized）へ追加
  const handleAddNewCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCaseInput.title.trim() || !newCaseInput.patientName.trim()) {
      alert('事例タイトルと患者名は必須項目です。');
      return;
    }

    const nextId = customCases.length > 0 ? Math.max(...customCases.map(c => c.id)) + 1 : 5;
    const customPatientId = `P_CUSTOM_${nextId}`;

    const newCase: CustomCase = {
      id: nextId,
      title: newCaseInput.title,
      category: newCaseInput.category,
      description: newCaseInput.description || '安全臨床検証マスターに自律追加されたシミュレーション事例です。新たに設定された特定の臨床アレルギーやバイタル動態、薬学禁忌情報に基づいてMEDISIS AIの自律判定性能をロード検証します。',
      patientId: customPatientId,
      patientName: newCaseInput.patientName,
      gender: newCaseInput.gender,
      birthDate: newCaseInput.birthDate,
      allergies: newCaseInput.allergies.split(',').map(s => s.trim()).filter(Boolean),
      contraindications: newCaseInput.contraindications.split(',').map(s => s.trim()).filter(Boolean),
      diagnoses: newCaseInput.diagnoses.split(',').map(s => s.trim()).filter(Boolean),
      vitals: {
        systolicBP: Number(newCaseInput.systolicBP) || 120,
        diastolicBP: Number(newCaseInput.diastolicBP) || 80,
        pulseRate: Number(newCaseInput.pulseRate) || 75,
        bodyTemp: Number(newCaseInput.bodyTemp) || 36.5,
        spO2: Number(newCaseInput.spO2) || 98,
        consciousness: newCaseInput.consciousness || '清明 (I-1)'
      },
      drugInput: {
        drugName: newCaseInput.drugName,
        genericName: newCaseInput.genericName,
        dosage: newCaseInput.dosage,
        route: newCaseInput.route,
        frequency: newCaseInput.frequency
      }
    };

    // 1. ローカル、サーバーの患者状態に同期追加
    const p: Patient = {
      id: newCase.patientId,
      name: newCase.patientName,
      kanaName: newCase.patientName.replace(/\s/g, '') + ' (カスタム患者)',
      gender: newCase.gender,
      birthDate: newCase.birthDate,
      allergies: newCase.allergies,
      contraindications: newCase.contraindications,
      diagnoses: newCase.diagnoses,
      vitals: newCase.vitals,
      currentPrescriptions: []
    };

    try {
      // サーバーを新規カスタム患者情報で同期更新
      await fetch('/api/patients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p)
      });
      
      const updatedCases = [...customCases, newCase];
      setCustomCases(updatedCases);
      localStorage.setItem('medisis_custom_cases', JSON.stringify(updatedCases));

      // 患者一覧の再ロード
      await fetchPatients();

      showToast(`新規検証事例「${newCase.title}」を臨床対策マスターへ登録しました。`);
      setShowAddCaseForm(false);
      
      // 自動切り替え
      setTimeout(() => {
        handleCaseChange(nextId);
      }, 300);
    } catch (err) {
      console.error('Failed to sync or create custom case', err);
    }
  };

  // カスタム事例の削除
  const handleDeleteCustomCase = (idToDelete: number) => {
    const updated = customCases.filter(c => c.id !== idToDelete);
    setCustomCases(updated);
    localStorage.setItem('medisis_custom_cases', JSON.stringify(updated));
    showToast('カスタム事例を検証プールから削除しました。');
    if (activeCase === idToDelete) {
      handleCaseChange(1);
    }
  };

  // AI（Gemini 3.5）を使ってWebニュースや事故記述から事例構成を自動生成する
  const handleAiExtractCase = async () => {
    if (!aiExtractUrl.trim() && !aiExtractText.trim()) {
      alert('医療安全ニュースのWeb URL、または事故事例の記述テキストをどちらか入力してください。');
      return;
    }

    setIsAiExtracting(true);
    try {
      const res = await fetch('/api/ai/extract-case', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: aiExtractUrl,
          rawText: aiExtractText
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'サーバーでのAI事例抽出に失敗しました。');
      }

      const data = await res.json();
      
      // 成功した場合は入力状態に流し込む
      setNewCaseInput({
        title: data.title || 'AI抽出：臨床監査事例',
        category: data.category || '交差禁忌',
        description: data.description || '',
        patientName: data.patientName || '徳川 康成',
        gender: data.gender === 'F' ? 'F' : 'M',
        birthDate: data.birthDate || '1970-01-01',
        diagnoses: data.diagnoses || '',
        allergies: data.allergies || '',
        contraindications: data.contraindications || '',
        systolicBP: Number(data.systolicBP) || 120,
        diastolicBP: 80,
        pulseRate: Number(data.pulseRate) || 75,
        bodyTemp: 36.6,
        spO2: Number(data.spO2) || 98,
        consciousness: '清明 (I-1)',
        drugName: data.drugName || '',
        genericName: data.genericName || '',
        dosage: data.dosage || '',
        route: data.route || '',
        frequency: data.frequency || '',
      });

      // フォームに入力されたことがわかるように、入力テキストをクリアしてフィードバック
      setAiExtractUrl('');
      setAiExtractText('');
      showToast('AIが医療安全情報から事例プロファイルを全自動生成しました！下のフォームで確認・微調整して、検証プールに登録してください。');
    } catch (err: any) {
      console.error(err);
      alert(`AIでの事例自動生成中にエラーが発生しました: ${err.message || err}`);
    } finally {
      setIsAiExtracting(false);
    }
  };

  const getActivePatient = (): Patient | undefined => {
    return patients.find(p => p.id === selectedPatientId);
  };

  const currentPatient = getActivePatient();

  // 初期化時に事例1を読み込む
  useEffect(() => {
    handleCaseChange(1);
  }, [patients]);

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col font-sans antialiased text-slate-800">
      
      {/* 1. Header / Silent-Green Header (平常時ノイズレス) */}
      <header className="sticky top-0 z-40 bg-white border-b border-gray-100 px-8 py-4 flex items-center justify-between shadow-xs">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 bg-brand-mint rounded-lg flex items-center justify-center shadow-xs">
            <span className="text-white font-bold text-lg font-display">M</span>
          </div>
          <span className="ml-3 text-lg font-semibold tracking-tight text-gray-800">
            AIインシデント対策センター <span className="text-brand-mint font-normal font-display text-sm ml-1.5 border-l border-gray-200 pl-2">MEDISIS</span>
          </span>
          <span className="hidden lg:inline-block text-[10px] text-slate-400 font-mono tracking-wider px-2 py-0.5 bg-slate-50 rounded-md uppercase ml-3">
            Kuwana Medical Center
          </span>
        </div>

        {/* サイレント・アシスタント リアルタイム監視インジケーター */}
        <div className="flex items-center gap-6">
          <div className="hidden md:flex items-center space-x-2">
            <div className="w-2 h-2 rounded-full bg-brand-mint shadow-[0_0_8px_rgba(76,175,147,0.6)]"></div>
            <span className="text-xs font-semibold text-gray-500 font-sans">System: AI Active</span>
          </div>
          
          <div className="h-4 w-px bg-gray-200 hidden md:block border-l"></div>

          <nav className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl text-xs font-medium border border-gray-100">
            <button
              onClick={() => { setActiveTab('dashboard'); setCriticalLock(false); }}
              className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer font-sans ${activeTab === 'dashboard' ? 'bg-white text-gray-900 shadow-xs border border-gray-200 font-semibold' : 'text-slate-400 hover:text-slate-600'}`}
              id="tab-dashboard"
            >
              安全臨床
            </button>
            <button
              onClick={() => { setActiveTab('zeroharm'); setCriticalLock(false); }}
              className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer font-sans ${activeTab === 'zeroharm' ? 'bg-white text-gray-900 shadow-xs border border-gray-200 font-semibold' : 'text-slate-400 hover:text-slate-600'}`}
              id="tab-zeroharm"
            >
              ヒヤリ・ハット (NLP)
            </button>
            <button
              onClick={() => { setActiveTab('logs'); setCriticalLock(false); }}
              className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer font-sans flex items-center gap-1.5 ${activeTab === 'logs' ? 'bg-white text-gray-900 shadow-xs border border-gray-200 font-semibold' : 'text-slate-400 hover:text-slate-600'}`}
              id="tab-logs"
            >
              センター監視ボード
              {overrideLogs.filter(l => l.status === 'PENDING_REVIEW').length > 0 && (
                <span className="bg-brand-danger text-white text-[9px] px-1.5 py-0.5 rounded-full font-bold">
                  {overrideLogs.filter(l => l.status === 'PENDING_REVIEW').length}
                </span>
              )}
            </button>
            <button
              onClick={() => { setActiveTab('techspec'); setCriticalLock(false); }}
              className={`px-4 py-1.5 rounded-lg transition-all cursor-pointer font-sans ${activeTab === 'techspec' ? 'bg-white text-gray-900 shadow-xs border border-gray-200 font-semibold' : 'text-slate-400 hover:text-slate-600'}`}
              id="tab-techspec"
            >
              技術設計
            </button>
          </nav>
        </div>
      </header>

      {/* メインスペース */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6">
        
        {/* トースト通知 */}
        <AnimatePresence>
          {successToast && (
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="fixed top-20 right-6 z-50 bg-slate-900 border border-slate-800 text-emerald-400 text-xs px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 max-w-md font-sans"
            >
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successToast}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2. タブごとの画面切り替え */}
        <AnimatePresence mode="wait">
          
          {/* TAP1: 臨床医療安全コックピット & シミュレーター */}
          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* センター設立背景・使命紹介バナー */}
              <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2.5 py-0.5 bg-brand-pill text-brand-mint rounded-full font-bold">センター設立背景と使命</span>
                    <span className="text-[10px] text-slate-400 font-mono">ESTABLISHED: PAST INCIDENT LESSONS</span>
                  </div>
                  <h2 className="text-xl font-bold text-gray-800 font-display">過去の医療事故を契機とした、院内インシデントの未然防止システム</h2>
                  <p className="text-xs text-slate-500 leading-relaxed max-w-4xl">
                    当センター（AIインシデント対策センター）は、過去の痛ましい医療事故の教訓から端を発し、二度と同じ過ちを繰り返さないため、かつ医療従事者の過重な認知負荷を劇的に低減するために設立されました。
                    電子カルテとリアルタイム同期する自律型監査エンジン「MEDISIS AI」が、現場に静かに寄り添い、あらゆるインシデントを「未然に完全遮断」します。
                  </p>
                </div>
                <div className="shrink-0 bg-brand-light-bg px-5 py-4 rounded-2xl border border-brand-mint/10 text-center md:text-left shadow-xs">
                  <span className="text-[10px] text-brand-mint font-bold uppercase tracking-wider block">自律安全スコア</span>
                  <span className="text-3xl font-extrabold text-brand-mint font-display leading-none">99.8%</span>
                  <span className="text-[9px] text-slate-400 block mt-1">目標値: 100% (Zero Harm)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* 左側：要件定義に基づく「4つの重大インシデント現場」シミュレーションセレクター */}
              <div className="lg:col-span-4 space-y-4">
                <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">インシデント現場の切り替え検証</h3>
                  
                  <div className="space-y-3">
                    {/* 事例1 */}
                    <button
                      onClick={() => handleCaseChange(1)}
                      className={`w-full text-left p-4 rounded-xl transition-all cursor-pointer border flex items-start gap-3 ${activeCase === 1 ? 'bg-brand-light-bg border-brand-mint border-opacity-30' : 'hover:bg-slate-50/50 border-transparent'}`}
                      id="cmd-case-1"
                    >
                      <div className={`p-2 rounded-lg shrink-0 ${activeCase === 1 ? 'bg-brand-mint text-white' : 'bg-slate-100 text-slate-400'}`}>
                        <Shield className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-wider font-mono text-slate-400">事例3.1</span>
                          <span className="text-[9px] font-semibold bg-red-50 text-red-700 px-1.5 py-0.5 rounded">交差禁忌</span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 mt-1 truncate">抗菌薬アレルギー誤投与完全遮断</h4>
                        <p className="text-xs text-slate-500 mt-0.5 leading-snug">ペニシリン系重篤アレルギー患者に、成分重複を監査せずセフェム系を誤処方した瞬間</p>
                      </div>
                    </button>

                    {/* 事例2 */}
                    <button
                      onClick={() => handleCaseChange(2)}
                      className={`w-full text-left p-4 rounded-xl transition-all cursor-pointer border flex items-start gap-3 ${activeCase === 2 ? 'bg-brand-light-bg border-brand-mint border-opacity-30' : 'hover:bg-slate-50/50 border-transparent'}`}
                      id="cmd-case-2"
                    >
                      <div className={`p-2 rounded-lg shrink-0 ${activeCase === 2 ? 'bg-brand-mint text-white' : 'bg-slate-100 text-slate-400'}`}>
                        <Camera className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-wider font-mono text-slate-400">事例3.2</span>
                          <span className="text-[9px] font-semibold bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded">エッジAI物理ロック</span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 mt-1 truncate">同姓・同室患者の輸血袋取り違え</h4>
                        <p className="text-xs text-slate-500 mt-0.5 leading-snug">同性の同室患者ベッドサイドでの、カメラ顔認証生体タグによる臨床接続の自律電子ロック</p>
                      </div>
                    </button>

                    {/* 事例3 */}
                    <button
                      onClick={() => handleCaseChange(3)}
                      className={`w-full text-left p-4 rounded-xl transition-all cursor-pointer border flex items-start gap-3 ${activeCase === 3 ? 'bg-brand-light-bg border-brand-mint border-opacity-30' : 'hover:bg-slate-50/50 border-transparent'}`}
                      id="cmd-case-3"
                    >
                      <div className={`p-2 rounded-lg shrink-0 ${activeCase === 3 ? 'bg-brand-mint text-white' : 'bg-slate-100 text-slate-400'}`}>
                        <Activity className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-wider font-mono text-slate-400">事例3.3</span>
                          <span className="text-[9px] font-semibold bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded">文脈臨床監査</span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 mt-1 truncate">不適切な鎮静剤（プロポフォール等）投与</h4>
                        <p className="text-xs text-slate-500 mt-0.5 leading-snug">急性心筋梗塞術後、低血圧虚脱を有する患者へのプロポフォール入力時に文脈AIが介入</p>
                      </div>
                    </button>

                    {/* 事例4 */}
                    <button
                      onClick={() => handleCaseChange(4)}
                      className={`w-full text-left p-4 rounded-xl transition-all cursor-pointer border flex items-start gap-3 ${activeCase === 4 ? 'bg-brand-light-bg border-brand-mint border-opacity-30' : 'hover:bg-slate-50/50 border-transparent'}`}
                      id="cmd-case-4"
                    >
                      <div className={`p-2 rounded-lg shrink-0 ${activeCase === 4 ? 'bg-brand-mint text-white' : 'bg-slate-100 text-slate-400'}`}>
                        <Eye className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase tracking-wider font-mono text-slate-400">事例3.4</span>
                          <span className="text-[9px] font-semibold bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">PACSダブルチェック</span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 mt-1 truncate font-sans">膵臓がん等のPACS見落とし防止</h4>
                        <p className="text-xs text-slate-500 mt-0.5 leading-snug">主目的とは無関係にオーダーされたCT上に写り込んだ微小な膵がん影をAIがプレハイライト</p>
                      </div>
                    </button>

                    {/* カスタム追加された動的事例プール */}
                    {customCases.map((cc) => (
                      <div key={cc.id} className="relative group">
                        <button
                          onClick={() => handleCaseChange(cc.id)}
                          className={`w-full text-left p-4 rounded-xl transition-all cursor-pointer border flex items-start gap-3 ${activeCase === cc.id ? 'bg-brand-light-bg border-brand-mint border-opacity-30' : 'hover:bg-slate-50/50 border-transparent'}`}
                        >
                          <div className={`p-2 rounded-lg shrink-0 ${activeCase === cc.id ? 'bg-brand-mint text-white' : 'bg-slate-100 text-slate-400'}`}>
                            <Shield className="w-4 h-4 text-brand-mint" />
                          </div>
                          <div className="min-w-0 flex-1 pr-8">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] uppercase tracking-wider font-mono text-slate-400">事例3.{cc.id} [検証]</span>
                              <span className="text-[9px] font-semibold bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded">{cc.category}</span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900 mt-1 truncate font-sans">{cc.title}</h4>
                            <p className="text-xs text-slate-500 mt-0.5 leading-snug truncate">{cc.description}</p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleDeleteCustomCase(cc.id); }}
                          className="absolute right-3 top-3 opacity-0 group-hover:opacity-100 px-2 py-1 text-[10px] font-bold text-red-500 hover:text-red-700 transition-opacity rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 shadow-3xs cursor-pointer"
                          title="この検証シナリオを削除"
                        >
                          削除
                        </button>
                      </div>
                    ))}

                    {/* 新規追加のトグルボタン */}
                    <button
                      type="button"
                      onClick={() => setShowAddCaseForm(!showAddCaseForm)}
                      className="w-full mt-2 text-center py-2.5 px-4 rounded-xl border border-dashed border-slate-300 hover:border-brand-mint hover:bg-[#F2FAF8] text-xs font-semibold text-slate-500 hover:text-brand-mint transition-all cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      {showAddCaseForm ? '✕ 作成フォームを閉じる' : '➕ インシデント検証事例・患者を追加'}
                    </button>
                  </div>
                </div>

                {/* 事例追加フォーム */}
                {showAddCaseForm && (
                  <div className="bg-white border border-gray-150 p-5 rounded-3xl mt-4 space-y-4 shadow-sm text-xs max-h-[600px] overflow-y-auto">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                      <span className="font-bold text-slate-800 font-sans">🛠️ 検証用カスタム事例シミュレーションの作成</span>
                      <span className="text-[9px] text-brand-mint bg-[#E6F4F1] font-semibold px-2 py-0.5 rounded font-mono">PLAYGROUND</span>
                    </div>

                    {/* 🌐 AI 医療インシデント事例自動構築モジュール (WEB / ニュース抽出) */}
                    <div className="bg-gradient-to-r from-teal-50/70 to-emerald-50/40 border border-brand-mint/20 p-4 rounded-2xl space-y-3 font-sans">
                      <div className="flex items-center gap-1.5 text-slate-800 font-bold text-xs">
                        <span className="text-base">🌐</span>
                        <span>AI 医療安全ニュース・Web等から事例自動構築</span>
                        <span className="ml-auto text-[9px] text-emerald-700 bg-emerald-100/70 font-semibold px-2 py-0.5 rounded font-mono">Powered by Gemini 3.5</span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-normal">
                        医療ニュースのURLを貼り付けるか、ヒヤリ・ハット事案の記述テキストを入力してください。AIが臨床バイタル、アレルギー、診断、被疑処方などを自律的に連動補完し、MEDISISのシミュレーションケースを数秒で設計します。
                      </p>

                      <div className="space-y-2.5">
                        {/* URL入力 */}
                        <div>
                          <label className="block text-[9px] text-slate-500 font-bold mb-1">ニュース・Web記事のURL</label>
                          <input
                            type="url"
                            value={aiExtractUrl}
                            onChange={(e) => setAiExtractUrl(e.target.value)}
                            placeholder="https://pmda.go.jp/... などの医療安全情報URL"
                            disabled={isAiExtracting}
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs outline-none focus:ring-1 focus:ring-brand-mint transition-all"
                          />
                        </div>

                        {/* テキストコピー */}
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <label className="block text-[9px] text-slate-500 font-bold">または：事故事例/ヒヤリハット記述のコピーテキスト</label>
                            {(aiExtractUrl || aiExtractText) && (
                              <button
                                type="button"
                                onClick={() => { setAiExtractUrl(''); setAiExtractText(''); }}
                                className="text-[9px] text-slate-400 hover:text-slate-600 underline cursor-pointer"
                              >
                                入力をクリア
                              </button>
                            )}
                          </div>
                          <textarea
                            value={aiExtractText}
                            onChange={(e) => setAiExtractText(e.target.value)}
                            placeholder="例：70代男性、アスピリン喘息の既往があったが担当医が見逃しロキソプロフェンナトリウムを指示。その後喘息発作が..."
                            disabled={isAiExtracting}
                            className="w-full bg-white border border-gray-200 rounded-xl p-2.5 text-xs h-16 resize-none outline-none focus:ring-1 focus:ring-brand-mint transition-all"
                          ></textarea>
                        </div>

                        {/* 実行ボタン */}
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={handleAiExtractCase}
                            disabled={isAiExtracting}
                            className="w-full py-2 px-4 rounded-xl bg-gradient-to-r from-brand-mint to-teal-600 hover:from-teal-600 hover:to-brand-mint text-white font-bold transition-all shadow-3xs cursor-pointer flex items-center justify-center gap-2 text-xs"
                          >
                            {isAiExtracting ? (
                              <>
                                <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full"></span>
                                <span>AIがWeb走査・臨床プロファイルを自律生成中...</span>
                              </>
                            ) : (
                              <>
                                <span>✨ AI事例プロファイルを自動構築（数秒）</span>
                              </>
                            )}
                          </button>
                        </div>

                        {isAiExtracting && (
                          <div className="text-[10px] text-emerald-800 bg-emerald-50/50 p-2.5 rounded-xl border border-emerald-100/50 space-y-1 animate-pulse">
                            <p className="font-bold">🔍 AI臨床分析エージェント稼働中...</p>
                            <p className="text-slate-500 leading-normal">
                              指定ソースから交差禁忌や誘発リスクのある被疑製品名、患者背景（バイタル、基礎疾患、アレルギー履歴）を取得し、MEDISISのコックピット検証規格に適した臨床形式（構造化JSON）へ自動最適化しています。
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="relative flex py-2 items-center">
                      <div className="flex-grow border-t border-gray-200"></div>
                      <span className="flex-shrink mx-4 text-gray-400 text-[10px] uppercase font-bold tracking-widest font-sans">抽出結果の確認・手動微調整</span>
                      <div className="flex-grow border-t border-gray-200"></div>
                    </div>

                    <form onSubmit={handleAddNewCase} className="space-y-4">
                      {/* シナリオ基本情報 */}
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[10px] text-slate-500 font-bold uppercase mb-1 font-sans">検証シナリオ（事例）のタイトル</label>
                          <input
                            type="text"
                            value={newCaseInput.title}
                            onChange={(e) => setNewCaseInput({ ...newCaseInput, title: e.target.value })}
                            placeholder="例：喘息既往へのロキソニン禁忌提示"
                            className="w-full bg-slate-50 border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-brand-mint outline-none"
                            required
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-500 font-bold uppercase mb-1 font-sans">分類（タグ）</label>
                            <select
                              value={newCaseInput.category}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, category: e.target.value })}
                              className="w-full bg-slate-50 border border-gray-200 rounded-xl px-2 py-2 text-xs outline-none focus:ring-1 focus:ring-brand-mint font-sans"
                            >
                              <option value="交差禁忌">交差禁忌</option>
                              <option value="バイタル違反">バイタル違反</option>
                              <option value="アレルギー警告">アレルギー警告</option>
                              <option value="疾患禁忌">疾患禁忌 (喘息等)</option>
                              <option value="用法用量逸脱">用法用量逸脱</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 font-bold uppercase mb-1 font-sans">被対象患者氏名</label>
                            <input
                              type="text"
                              value={newCaseInput.patientName}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, patientName: e.target.value })}
                              className="w-full bg-slate-50 border border-gray-200 rounded-xl px-3 py-2 text-xs focus:ring-1 focus:ring-brand-mint outline-none"
                              required
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] text-slate-500 font-bold uppercase mb-1 font-sans">事例シナリオの説明</label>
                          <textarea
                            value={newCaseInput.description}
                            onChange={(e) => setNewCaseInput({ ...newCaseInput, description: e.target.value })}
                            placeholder="例：アスピリン喘息の既往がある患者に、解熱目的で非ステロイド性抗炎症薬(ロキソプロフェン)を誤って指示した重大不注意を検知・遮断する事例。"
                            className="w-full bg-slate-50 border border-gray-200 rounded-xl p-3 text-xs h-20 resize-none focus:ring-1 focus:ring-brand-mint outline-none"
                          ></textarea>
                        </div>
                      </div>

                      {/* 患者臨床データプロファイル設定 */}
                      <div className="p-3 bg-slate-50 border border-gray-150 rounded-2xl space-y-3 font-sans">
                        <span className="font-bold text-[10px] text-slate-500 tracking-wider block uppercase">🧬 仮想臨床プロファイル設定 (EHR同期)</span>
                        
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">アレルギー既往 (カンマ区切り)</label>
                            <input
                              type="text"
                              value={newCaseInput.allergies}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, allergies: e.target.value })}
                              placeholder="アスピリン, ペニシリン"
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-brand-mint"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">禁忌診断・指定 (カンマ区切り)</label>
                            <input
                              type="text"
                              value={newCaseInput.contraindications}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, contraindications: e.target.value })}
                              placeholder="アスピリン喘息, 既往重篤ショック"
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-brand-mint"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">主病名 / 診断 (カンマ区切り)</label>
                          <input
                            type="text"
                            value={newCaseInput.diagnoses}
                            onChange={(e) => setNewCaseInput({ ...newCaseInput, diagnoses: e.target.value })}
                            placeholder="慢性気管支喘息, 急性扁桃炎"
                            className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-brand-mint"
                          />
                        </div>

                        {/* バイタル */}
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">血圧(収縮期)</label>
                            <input
                              type="number"
                              value={newCaseInput.systolicBP}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, systolicBP: Number(e.target.value) })}
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">脈拍数(bpm)</label>
                            <input
                              type="number"
                              value={newCaseInput.pulseRate}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, pulseRate: Number(e.target.value) })}
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">SPO2(%)</label>
                            <input
                              type="number"
                              value={newCaseInput.spO2}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, spO2: Number(e.target.value) })}
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      {/* 投薬指示 */}
                      <div className="p-3 bg-slate-50 border border-gray-150 rounded-2xl space-y-3 font-sans">
                        <span className="font-bold text-[10px] text-slate-500 tracking-wider block uppercase">💊 重大エラーを誘発する被疑製品の処方</span>
                        
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">処方薬の名称 (商品名)</label>
                            <input
                              type="text"
                              value={newCaseInput.drugName}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, drugName: e.target.value })}
                              placeholder="ロキソニン錠60mg"
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-brand-mint"
                              required
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">有効主成分名・一般名</label>
                            <input
                              type="text"
                              value={newCaseInput.genericName}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, genericName: e.target.value })}
                              placeholder="ロキソプロフェンナトリウム水和物"
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-brand-mint"
                              required
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">用量</label>
                            <input
                              type="text"
                              value={newCaseInput.dosage}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, dosage: e.target.value })}
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">ルート</label>
                            <input
                              type="text"
                              value={newCaseInput.route}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, route: e.target.value })}
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-400 font-semibold mb-0.5">頻度</label>
                            <input
                              type="text"
                              value={newCaseInput.frequency}
                              onChange={(e) => setNewCaseInput({ ...newCaseInput, frequency: e.target.value })}
                              className="w-full bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      {/* アクションボタン */}
                      <div className="flex gap-2 pt-2 border-t border-gray-100 font-sans">
                        <button
                          type="button"
                          onClick={() => setShowAddCaseForm(false)}
                          className="flex-1 bg-white border border-gray-300 hover:bg-slate-50 text-slate-700 py-2 rounded-xl font-medium transition-all text-center cursor-pointer"
                        >
                          閉じる
                        </button>
                        <button
                          type="submit"
                          className="flex-1 bg-brand-mint hover:bg-opacity-90 text-white py-2 rounded-xl font-bold transition-all text-center cursor-pointer shadow-3xs"
                        >
                          検証事例に登録して選択
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* 選択中の患者基本情報カード */}
                {currentPatient && (
                  <div className="bg-white border border-gray-100 rounded-3xl p-6 shadow-sm">
                    <div className="flex justify-between items-start mb-4">
                      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest">被対象患者 (EHR同期)</h3>
                      <span className="text-xs font-mono bg-[#E6F4F1] text-brand-mint px-2.5 py-0.5 rounded-full font-bold">#{currentPatient.id}</span>
                    </div>

                    <div className="flex items-center gap-3 pb-4 border-b border-gray-50">
                      <div className="w-10 h-10 bg-brand-light-bg text-brand-mint rounded-lg flex items-center justify-center font-bold text-sm">
                        {currentPatient.name.substring(0, 1)}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-gray-850">{currentPatient.name} <span className="text-xs font-normal text-slate-400">({currentPatient.gender === 'M' ? '男性' : '女性'} / {new Date().getFullYear() - new Date(currentPatient.birthDate).getFullYear()}歳)</span></h3>
                        <p className="text-[11px] text-slate-400 font-mono tracking-wide">{currentPatient.kanaName}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 py-3 border-b border-gray-50 text-xs">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider mb-0.5">主病名</span>
                        <span className="font-semibold text-slate-800">{currentPatient.diagnoses.join(', ') || '未特定'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider mb-0.5">アレルギー歴</span>
                        <span className="font-bold text-brand-danger">{currentPatient.allergies.join(', ') || '特になし'}</span>
                      </div>
                    </div>

                    {/* リアルタイムバイタルサイン */}
                    <div className="pt-4">
                      <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5 mb-3">
                        <Activity className="w-3.5 h-3.5 text-brand-mint" />
                        患者バイタル監視モニター
                      </h4>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="bg-gray-50/50 p-2 rounded-xl border border-gray-100">
                          <span className="text-[9px] text-slate-400 block font-semibold mb-0.5">血圧 BP</span>
                          <span className={`text-[11px] font-bold font-mono ${currentPatient.vitals.systolicBP < 90 ? 'text-brand-danger' : 'text-slate-700'}`}>
                            {currentPatient.vitals.systolicBP}/{currentPatient.vitals.diastolicBP}
                          </span>
                        </div>
                        <div className="bg-gray-50/50 p-2 rounded-xl border border-gray-100">
                          <span className="text-[9px] text-slate-400 block font-semibold mb-0.5">脈拍 PR</span>
                          <span className={`text-[11px] font-bold font-mono ${currentPatient.vitals.pulseRate > 100 ? 'text-brand-danger' : 'text-slate-700'}`}>
                            {currentPatient.vitals.pulseRate}
                          </span>
                        </div>
                        <div className="bg-gray-50/50 p-2 rounded-xl border border-gray-100">
                          <span className="text-[9px] text-slate-400 block font-semibold mb-0.5">SpO₂</span>
                          <span className={`text-[11px] font-bold font-mono ${currentPatient.vitals.spO2 < 93 ? 'text-brand-danger' : 'text-slate-700'}`}>
                            {currentPatient.vitals.spO2}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 右側：選択中の臨床インシデント事例を体験するコックピットUI */}
              <div className="lg:col-span-8 space-y-6">
                
                {/* 事例1: 抗菌薬アレルギー禁忌誤投与の完全遮断 */}
                {activeCase === 1 && currentPatient && (
                  <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <span className="text-[10px] bg-red-50 text-red-700 font-bold px-2 py-0.5 rounded uppercase tracking-wider">事例 3.1</span>
                        <h3 className="text-base font-bold text-slate-900 mt-1">抗菌薬の成分交差アレルギー誤投与監査シミュレーション</h3>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-400 block">臨床現場:</span>
                        <span className="text-xs font-bold text-slate-700">ICU / 一般病棟 処方オーダー</span>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-dashed border-slate-200 space-y-3">
                      <div>
                        <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-1.5 font-sans">
                          <Info className="w-4 h-4 text-brand-mint" />
                          事例説明・交差禁忌シナリオ
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed font-sans">
                          医師（今井医師）が処方する瞬間、システムは単に「商品名」のみを照合するのではなく、投薬の<strong>「有効成分（セフトリアキソン：セフェム系）」単位</strong>で、患者の過去の「ペニシリン系重篤ショックアレルギー（禁忌情報）」との交差可能性（確率3〜10%で感作発症）を裏側で自律監査し、致命的インシデント（ショック死）になる前に自動遮断します。
                        </p>
                      </div>
                      <div className="bg-white border border-gray-150 p-3 rounded-xl space-y-1.5 font-sans">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block font-semibold">🧪 運用・デモ検証手順（例題のやり方）</span>
                        <ol className="text-[11px] text-slate-600 space-y-1 list-decimal list-inside pl-1">
                          <li>現在の対象患者が「<strong>今井 寛</strong>様」であることを左下のカードで確認（ペニシリン過敏既往者）。</li>
                          <li>処方欄の「一般名」が<strong>「セフトリアキソンナトリウム」</strong>であることを確認。</li>
                          <li>右下の「<strong>処方薬を電子的カルテへ登録 (AI監査自動介入)</strong>」を実行。</li>
                          <li>MEDISIS AIが成分単位での交差禁忌を瞬時に検出し、<strong>電子的制御の安全警告ロック（処方制限）</strong>が稼働されるのを確認してください。</li>
                        </ol>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h4 className="text-xs font-bold text-slate-800">1. 患者薬務オーダー（新規抗菌薬処方の追加）</h4>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">処方薬剤商品名 (見えやすい名称)</label>
                          <input
                            type="text"
                            value={newDrugInput.drugName}
                            onChange={(e) => setNewDrugInput({ ...newDrugInput, drugName: e.target.value })}
                            className="w-full text-xs border border-slate-200 bg-slate-50 rounded-lg p-2.5 outline-none focus:border-emerald-400 transition-colors font-mono font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">一般名・臨床成分名 (AI監査の重要基軸)</label>
                          <input
                            type="text"
                            value={newDrugInput.genericName}
                            onChange={(e) => setNewDrugInput({ ...newDrugInput, genericName: e.target.value })}
                            className="w-full text-xs border border-slate-200 bg-slate-50 rounded-lg p-2.5 outline-none focus:border-emerald-400 transition-colors font-mono"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <span className="block text-[10px] text-slate-400 mb-1">1回投与量</span>
                          <input
                            type="text"
                            value={newDrugInput.dosage}
                            onChange={(e) => setNewDrugInput({ ...newDrugInput, dosage: e.target.value })}
                            className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:border-emerald-400"
                          />
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-400 mb-1">投与ルート</span>
                          <input
                            type="text"
                            value={newDrugInput.route}
                            onChange={(e) => setNewDrugInput({ ...newDrugInput, route: e.target.value })}
                            className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:border-emerald-400"
                          />
                        </div>
                        <div>
                          <span className="block text-[10px] text-slate-400 mb-1">投与頻度</span>
                          <input
                            type="text"
                            value={newDrugInput.frequency}
                            onChange={(e) => setNewDrugInput({ ...newDrugInput, frequency: e.target.value })}
                            className="w-full text-xs border border-slate-200 rounded-lg p-2 focus:border-emerald-400"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end pt-2">
                        <button
                          onClick={triggerRxAudit}
                          disabled={isAuditing}
                          className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold text-xs rounded-xl shadow-sm cursor-pointer transition-all flex items-center gap-2"
                          id="btn-prescribe-add"
                        >
                          {isAuditing ? (
                            <>
                              <Activity className="w-4 h-4 animate-spin text-white" />
                              インテリジェントAI交差監査実行中...
                            </>
                          ) : (
                            <>
                              <Shield className="w-4 h-4 text-emerald-100" />
                              処方薬を電子的カルテへ登録 (AI監査自動介入)
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* 通常時のサイレント・アシスト判定のアウトプット */}
                    {auditResult && auditResult.riskLevel === 'SAFE' && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-4 flex items-start gap-3 mt-4"
                      >
                        <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-bold text-emerald-900">{auditResult.title}</h4>
                          <p className="text-xs text-slate-600 leading-relaxed mt-1">{auditResult.explanation}</p>
                          <p className="text-[10px] text-slate-400 font-mono mt-2 flex items-center gap-1">
                            <Database className="w-3.5 h-3.5 text-slate-400" /> {auditResult.guidelineEvidence}
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </div>
                )}

                {/* 事例2: 患者取り違え（スマートカメラ生体ロック） */}
                {activeCase === 2 && currentPatient && (
                  <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <span className="text-[10px] bg-orange-50 text-orange-700 font-bold px-2 py-0.5 rounded uppercase tracking-wider">事例 3.2</span>
                        <h3 className="text-base font-bold text-slate-900 mt-1">同姓・同室患者の輸血・採血取り違えスマートエッジ遮断</h3>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-400 block">臨床現場:</span>
                        <span className="text-xs font-bold text-slate-700">3F一般病棟 2人部屋（今井病室）</span>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-dashed border-slate-200 space-y-3">
                      <div>
                        <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-1.5 font-sans">
                          <Info className="w-4 h-4 text-brand-mint" />
                          事例説明・臨床シナリオ
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed font-sans">
                          同一病室に「今井 寛」様と「今井 浩二」様という同姓かつ年齢が近い患者が同室入院中。
                          点滴直前に、スマートカメラが患者の顔と血液バッグのバーコードをエッジAIで同時に高速スキャン。
                          「他人向け」のバッグであることを感知すると、輸血ポンプの電子ロックが働き物理的に遮断され、即座に臨床接続を防ぎます。
                        </p>
                      </div>
                      <div className="bg-white border border-gray-150 p-3 rounded-xl space-y-1.5 font-sans">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block font-semibold">🧪 運用・デモ検証手順（例題のやり方）</span>
                        <ol className="text-[11px] text-slate-600 space-y-1 list-decimal list-inside pl-1 font-sans">
                          <li>最初は「生体走査対象：未認識（ロック中）」となっています。</li>
                          <li>下のシミュレーター操作で、「<strong>🔴 まちがった輸血袋をかざす</strong>」をクリック。</li>
                          <li>画面内のスマートカメラが「顔と血液バッグの不一致（AB型とB型の誤判定）」を瞬時に検出し、<strong>物理的シャッターロック（警告全点滅）</strong>が発動するのを確認。</li>
                          <li>その後、「<strong>🟢 ただしい本人血袋をかざす</strong>」をクリックすると、ロックが解除されて道が開かれます。</li>
                        </ol>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* カメラ・生体センサーエミュレーター */}
                      <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-900 relative aspect-video flex flex-col justify-between p-4 shadow-inner text-white font-mono">
                        {/* 走査中のエフェクト */}
                        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900/10 via-slate-900/50 to-slate-950 pointer-events-none z-10"></div>
                        
                        {cameraScanMode !== 'UNSCAN' && (
                          <div className="absolute inset-x-0 h-0.5 bg-emerald-500/80 shadow-[0_0_10px_#10b981] animate-bounce top-5 z-20 pointer-events-none"></div>
                        )}

                        <div className="flex justify-between items-start z-20 text-[10px]">
                          <span className="flex items-center gap-1.5 bg-slate-800/80 px-2 py-1 rounded border border-slate-700">
                            <Camera className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                            BEDSIDE SMART CAMERA NODE #308
                          </span>
                          <span className="text-slate-400 font-mono">2026-05-28 UTC</span>
                        </div>

                        {/* カメラの真ん中のビジュアル状態 */}
                        <div className="my-auto text-center z-20 py-4">
                          {cameraScanMode === 'UNSCAN' && (
                            <div className="space-y-2">
                              <User className="w-12 h-12 text-slate-500 mx-auto animate-pulse" />
                              <p className="text-xs text-slate-300">生体走査対象：未認識</p>
                              <p className="text-[9px] text-slate-500">下のボタンで輸血バッグをかざして検証を開始してください</p>
                            </div>
                          )}

                          {cameraScanMode === 'MISMATCH' && (
                            <motion.div
                              initial={{ scale: 0.95 }}
                              animate={{ scale: 1 }}
                              className="space-y-1"
                            >
                              <AlertTriangle className="w-14 h-14 text-red-500 mx-auto animate-bounce" />
                              <h4 className="text-sm font-bold text-red-500 tracking-wide uppercase">PATIENT MISMATCH!! / 患者誤認を警告</h4>
                              <p className="text-xs text-white">ベッドサイド患者: 今井 寛 [P001]</p>
                              <p className="text-xs text-red-400 font-semibold">取得バーコード: 今井 浩二 [P002] 向けAB型輸血袋</p>
                            </motion.div>
                          )}

                          {cameraScanMode === 'MATCH' && (
                            <div className="space-y-1">
                              <CheckCircle className="w-14 h-14 text-emerald-500 mx-auto" />
                              <h4 className="text-sm font-bold text-emerald-400 tracking-wide uppercase">PATIENT VERIFIED / 本人一致</h4>
                              <p className="text-xs text-white">ベッドサイド患者: 今井 寛 [P001] (O型)</p>
                              <p className="text-xs text-emerald-400">一致確認: 今井 寛 向けO型輸血バッグ</p>
                            </div>
                          )}
                        </div>

                        {/* 下部ステータス */}
                        <div className="flex justify-between items-end z-20 text-[10px]">
                          <span className="text-slate-400">FPS: 30 / LATENCY: ~4ms / EDGE</span>
                          <span className={`px-2 py-0.5 rounded font-bold ${cameraScanMode === 'MISMATCH' ? 'bg-red-500/20 text-red-400 border border-red-500/50' : cameraScanMode === 'MATCH' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50' : 'bg-slate-800 text-slate-400'}`}>
                            {cameraScanMode === 'MISMATCH' ? 'LOCK ACTIVE' : cameraScanMode === 'MATCH' ? 'UNLOCKED' : 'STANDBY'}
                          </span>
                        </div>
                      </div>

                      {/* 物理デバイスコントローラー & 輸血ポンプ状態 */}
                      <div className="border border-slate-200 rounded-2xl p-5 flex flex-col justify-between bg-slate-50/50 space-y-4">
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 mb-2">2. 生体ロック式テルフュージョン輸血ポンプ</h4>
                          
                          {/* ポンプ画面エミュレーター */}
                          <div className={`p-4 rounded-xl border flex items-center justify-between ${case2PhysicalLock ? 'bg-red-50 border-red-200 text-red-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                            <div className="flex items-center gap-3">
                              {case2PhysicalLock ? (
                                <Lock className="w-8 h-8 text-red-600 animate-pulse" />
                              ) : (
                                <Unlock className="w-8 h-8 text-emerald-600 animate-pulse" />
                              )}
                              <div>
                                <span className="text-[10px] block uppercase tracking-wider font-mono">PUMP LOCK UNIT</span>
                                <span className="text-xs font-bold">
                                  {case2PhysicalLock ? (
                                    <span className="text-red-700 animate-pulse font-sans">物理的電子ロック：強制緊止中 (開錠不可)</span>
                                  ) : (
                                    <span className="text-emerald-700">システム正常開錠：操作可能</span>
                                  )}
                                </span>
                              </div>
                            </div>
                            <span className="text-xs font-mono font-bold bg-white px-2.5 py-1 rounded-lg shadow-sm border border-slate-100">
                              {case2PhysicalLock ? '0.0 mL/h' : '45.0 mL/h'}
                            </span>
                          </div>
                          
                          <p className="text-[11px] text-slate-500 leading-relaxed mt-3">
                            {case2PhysicalLock ? (
                              '⚠️ エッジAIが取り違え不一致を検知している間、輸血ポンプのバルブ・電子キーは完全に物理ロックされ、医師・看護師がいかなるボタン操作をしても動作しません。人命の誤投与を100%遮断します。'
                            ) : (
                              '✅ 正しい患者認証により、システムの電子キーがロック解除され、規定速度での輸血投与ラインが安全に確立されました。'
                            )}
                          </p>
                        </div>

                        {/* シミュレーション操作ボタン */}
                        <div className="space-y-2 pt-2">
                          <span className="text-[10px] text-slate-400 block uppercase font-mono">シミュレーターを操作する</span>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => { simulateCase2Scan('MISMATCH'); }}
                              className="px-3 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-xl cursor-pointer transition-all text-center flex items-center justify-center gap-1.5"
                              id="btn-scan-mismatch"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              まちがった輸血袋をかざす
                            </button>
                            <button
                              onClick={() => { simulateCase2Scan('MATCH'); }}
                              className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl cursor-pointer transition-all text-center flex items-center justify-center gap-1.5"
                              id="btn-scan-match"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              ただしい本人血袋をかざす
                            </button>
                          </div>
                          {case2PhysicalLock && cameraScanMode === 'MISMATCH' && (
                            <button
                              onClick={() => {
                                setAuditResult({
                                  riskLevel: 'DANGER',
                                  title: '患者取り違え：今井寛ベッドにおけるAB型血袋スキャン不一致',
                                  explanation: 'エッジAIスマートカメラ走査の結果、ベッドサイド滞在患者(O型:今井寛)と、手渡された血液バッグ(AB型:今井浩二向け)が、100%不一致しました。患者取り違えによる異型輸血は急性血管内溶血を引き起こす致死的な過誤です。',
                                  guidelineEvidence: '厚生労働省 輸血療法の実施に関する指針 (2025改訂版)',
                                  alternativeSuggestions: ['直ちに輸血バッグを回収し、正しい今井寛様向け血液パック(O型)を再取得してください。', '同姓同室患者のベッド位置、リストバンド生体識別子を再確認してください。']
                                });
                                setCriticalLock(true);
                              }}
                              className="w-full py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-[10px] font-mono rounded-lg transition-colors cursor-pointer"
                            >
                              この危険性の根拠(XAI)・安全対策書を表示する
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 事例3: 鎮静剤の不適切投与の防止（文脈理解） */}
                {activeCase === 3 && currentPatient && (
                  <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <span className="text-[10px] bg-amber-50 text-amber-700 font-bold px-2 py-0.5 rounded uppercase tracking-wider">事例 3.3</span>
                        <h3 className="text-base font-bold text-slate-900 mt-1">急性心筋梗塞虚脱における鎮静剤不適切投与の文脈AI監査</h3>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-400 block">臨床現場:</span>
                        <span className="text-xs font-bold text-slate-700 text-red-600">救急救命・術後集中治療室 (AMI直後)</span>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-dashed border-slate-200 space-y-3">
                      <div>
                        <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-1.5 font-sans">
                          <Info className="w-4 h-4 text-brand-mint" />
                          事例説明・臨床文脈シナリオ
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed font-sans">
                          対象患者「佐藤 美咲」様は、急性心筋梗塞（AMI）術後の回復室管理下。心原生ショックに伴い<strong>著しい低血圧（収縮期 84 mmHg）</strong>、<strong>頻脈（118 bpm）</strong>、<strong>酸素不全（SpO₂ 91%）</strong>の極めて危険な情勢にあります。
                          この「虚脱バイタル文脈」に対し、血管拡張と心抑制を強く引き起こす「プロポフォール（強力鎮静薬）」の追加指示が行われようとした瞬間、MEDISIS AIがそれをカルテとリアルタイム交差分析して強制遮断します。
                        </p>
                      </div>
                      <div className="bg-white border border-gray-150 p-3 rounded-xl space-y-1.5 font-sans">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block font-semibold">🧪 運用・デモ検証手順（例題のやり方）</span>
                        <ol className="text-[11px] text-slate-600 space-y-1 list-decimal list-inside pl-1 font-sans">
                          <li>現在の患者が「<strong>佐藤 美咲</strong>様」であることを左下のカードで確認（極度低血圧・急性心筋梗塞）。</li>
                          <li>予定投与薬物に「<strong>プロポフォール注1%「ディプリバン」</strong>」が入力されていることを確認。</li>
                          <li>中段右の「<strong>このバイタル情勢下で処方を走査する</strong>」ボタンをクリック。</li>
                          <li>MEDISIS AIがカルテの低血圧ショック情勢と薬物動態を統合的に読解し、<strong>安全電子ロック（警告）</strong>が作動することを確認してください。</li>
                        </ol>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="bg-red-50/40 border border-red-200 rounded-xl p-4">
                        <h4 className="text-xs font-bold text-red-900 flex items-center gap-1.5 mb-2">
                          <TrendingDown className="w-4 h-4 text-red-700" />
                          電子カルテ同期の警戒対象バイタルサイン
                        </h4>
                        <div className="grid grid-cols-4 gap-3 text-center">
                          <div className="bg-white p-2 rounded-lg border border-red-100">
                            <span className="text-[9px] text-slate-400 block">血圧 (BP)</span>
                            <span className="text-xs font-bold text-red-700 font-mono">84 / 50</span>
                            <span className="text-[8px] text-red-500 block">極度低血圧</span>
                          </div>
                          <div className="bg-white p-2 rounded-lg border border-red-100">
                            <span className="text-[9px] text-slate-400 block">脈拍 (PR)</span>
                            <span className="text-xs font-bold text-red-700 font-mono">118 bpm</span>
                            <span className="text-[8px] text-red-500 block">代償性頻脈</span>
                          </div>
                          <div className="bg-white p-2 rounded-lg border border-red-100">
                            <span className="text-[9px] text-slate-400 block">SpO₂</span>
                            <span className="text-xs font-bold text-red-700 font-mono">91%</span>
                            <span className="text-[8px] text-red-500 block">呼吸圧迫</span>
                          </div>
                          <div className="bg-white p-2 rounded-lg border border-red-100">
                            <span className="text-[9px] text-slate-400 block">病名</span>
                            <span className="text-xs font-bold text-red-700 block truncate">急性心筋梗塞</span>
                            <span className="text-[8px] text-red-500 block">心筋筋原血流障害</span>
                          </div>
                        </div>
                      </div>

                      <div className="border border-slate-100 p-4 rounded-xl space-y-3">
                        <h4 className="text-xs font-bold text-slate-800">1. 新規に指示されようとしている鎮静薬剤</h4>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <span className="text-[10px] text-slate-400">予定投与薬物：</span>
                            <input
                              type="text"
                              value={newDrugInput.drugName}
                              onChange={(e) => setNewDrugInput({ ...newDrugInput, drugName: e.target.value })}
                              className="w-full text-xs font-mono font-medium border border-slate-200 bg-slate-50 p-2 rounded-lg mt-1 outline-none"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400">成分・クラス：</span>
                            <input
                              type="text"
                              value={newDrugInput.genericName}
                              onChange={(e) => setNewDrugInput({ ...newDrugInput, genericName: e.target.value })}
                              className="w-full text-xs font-mono border border-slate-200 bg-slate-50 p-2 rounded-lg mt-1 outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end pt-2">
                          <button
                            onClick={triggerRxAudit}
                            disabled={isAuditing}
                            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold text-xs rounded-xl shadow-sm cursor-pointer transition-all flex items-center gap-2"
                            id="btn-prescribe-add-ami"
                          >
                            {isAuditing ? (
                              <>
                                <Activity className="w-4 h-4 animate-spin text-white" />
                                カルテ文脈AI監査中...
                              </>
                            ) : (
                              <>
                                <Shield className="w-4 h-4 text-emerald-100" />
                                このバイタル情勢下で処方を走査する
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                    </div>
                  </div>
                )}

                {/* 事例4: CT画像等の悪性腫瘍見落とし防止（PACSダブルチェック） */}
                {activeCase === 4 && currentPatient && (
                  <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-6">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <span className="text-[10px] bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded uppercase tracking-wider">事例 3.4</span>
                        <h3 className="text-base font-bold text-slate-900 mt-1">PACS画像における偶発的悪性腫瘍（すい臓がん等）見落とし防止AI</h3>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-400 block">臨床現場:</span>
                        <span className="text-xs font-bold text-slate-700">放射線画像ビューア PACS同期</span>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-dashed border-slate-200 space-y-3">
                      <div>
                        <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-1.5 font-sans">
                          <Info className="w-4 h-4 text-brand-mint" />
                          事例説明・臨床注意の盲点シナリオ
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed font-sans">
                          患者「鈴木 昭三」様は便秘精査目的で「腹部単純CT」を撮影。
                          医師は大腸の宿便状態（胃腸疾患などの本来の主訴目的）に気を取られがち（画像診断における「注意の盲点」：ヒューマンエラー要因）ですが、画像診断AIがバックグラウンドで自動スキャンを完了させており、膵尾部に潜む「微小低吸収域（3mmがん影）」をあらかじめ<strong>桃色の高輝度ROIサークル</strong>でプレマーキング表示。医師の認知バイアスによるスクリーニング漏れを完全に防ぎます。
                        </p>
                      </div>
                      <div className="bg-white border border-gray-150 p-3 rounded-xl space-y-1.5 font-sans">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block font-semibold">🧪 運用・デモ検証手順（例題のやり方）</span>
                        <ol className="text-[11px] text-slate-600 space-y-1 list-decimal list-inside pl-1 font-sans">
                          <li>現在の患者が「<strong>鈴木 昭三</strong>様」であることを左下のカードで確認（主病名：習慣性便秘）。</li>
                          <li>中段左側の「PACSビューアエミュレーション」画面において、AIの支援マーキング（桃色サークルの<strong>「AI 膵尾部がん疑い?」</strong>）がプレ表示されているのを確認。</li>
                          <li>中段右側の「PACSバックグラウンドAI解析情報」ボックスで、AIが出力した<strong>悪性腫瘍の所見警告（膵尾部腫瘤、周囲浸潤疑い）</strong>を査読。</li>
                          <li>査読が完了したら、一番下の「<strong>見落としなし：膵がん疑いを確認し「精密検査」オーダーへ移行</strong>」ボタンをクリックして、早期精密治療をオーダー。</li>
                        </ol>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      
                      {/* PACSビューアエミュレータ */}
                      <div className="bg-slate-950 rounded-2xl p-4 border border-slate-800 text-slate-100 font-mono aspect-square flex flex-col justify-between shadow-2xl relative select-none">
                        
                        {/* カメラの輝度スケールなどの医療用っぽいデザイン */}
                        <div className="absolute top-4 left-4 z-10 text-[9px] bg-black/60 p-2 rounded border border-slate-800">
                          <span>PATIENT ID: {currentPatient.id}</span><br />
                          <span>BODY: ABDOMEN CT NON-CONTRAST</span><br />
                          <span>SLICE: 114/255</span>
                        </div>

                        {/* CT画像擬似SVGビジュアル (膵臓部分) */}
                        <div className="my-auto relative flex justify-center items-center h-48 w-full select-none pointer-events-none">
                          <svg viewBox="0 0 200 200" className="w-full h-full opacity-70">
                            {/* お腹の輪切り簡略図 */}
                            <path d="M 30,100 A 70,70 0 1,1 170,100 A 70,60 0 1,1 30,100" fill="none" stroke="#334155" strokeWidth="3" />
                            {/* 背骨 */}
                            <rect x="90" y="150" width="20" height="20" rx="3" fill="#1e293b" stroke="#475569" strokeWidth="1" />
                            {/* 胃 */}
                            <path d="M 50,70 Q 70,50 90,65 Q 110,80 90,95 Q 60,95 50,70" fill="#0f172a" stroke="#1e293b" strokeWidth="1" />
                            {/* すい臓 (Pancreas) */}
                            <path d="M 90,85 Q 120,80 145,100 Q 155,110 135,115 Q 110,110 90,85" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
                            
                            {/* 宿便のある結腸 */}
                            <circle cx="50" cy="120" r="12" fill="none" stroke="#334155" />
                            <circle cx="50" cy="120" r="6" fill="#1e293b" />
                          </svg>

                          {/* AI ROI Highlight マーク */}
                          {currentPatient.imagingData?.hasAiHighlight && (
                            <motion.div
                              initial={{ scale: 0.8, opacity: 0 }}
                              animate={{ scale: [1, 1.15, 1], opacity: 1 }}
                              transition={{ repeat: Infinity, duration: 2.2 }}
                              className="absolute top-20 right-20"
                              style={{ transform: 'translate(40%, -10%)' }}
                            >
                              {/* 標識サークル */}
                              <div className="w-10 h-10 border-2 border-rose-500 rounded-full flex items-center justify-center animate-pulse shadow-[0_0_12px_#f43f5e]">
                                <span className="bg-rose-500 text-white text-[7px] font-bold px-1 py-0.5 rounded">AI 膵尾部がん疑い?</span>
                              </div>
                            </motion.div>
                          )}
                        </div>

                        <div className="flex justify-between items-end text-[9px] text-slate-500 z-10">
                          <span>PACS CONNECTED: TRUE</span>
                          <span className="text-rose-400 font-bold flex items-center gap-1">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500"></span>
                            </span>
                            PACS AI DOUBLE-CHECK OK
                          </span>
                        </div>
                      </div>

                      {/* 診断支援・見落とし防止解説 */}
                      <div className="border border-slate-200 rounded-2xl p-5 bg-slate-50/50 flex flex-col justify-between space-y-4">
                        <div className="space-y-3">
                          <h4 className="text-xs font-bold text-slate-900">PACSバックグラウンドAI解析情報</h4>
                          <span className="text-[10px] bg-rose-50 text-rose-700 font-bold px-2 py-0.5 rounded">関心領域 (ROI) 警告度: HIGH</span>
                          
                          <div className="bg-white p-3 rounded-xl border border-slate-100 space-y-1.5 text-xs text-slate-600">
                            <p className="font-bold text-slate-900 border-b border-slate-100 pb-1 flex items-center gap-1.5">
                              <Info className="w-4 h-4 text-rose-500" />
                              画像診断AI自動所見 (PACSプレビュー)
                            </p>
                            <p className="leading-relaxed text-[11px]">
                              {currentPatient.imagingData?.aiFindings}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2">
                          <h5 className="text-[10px] text-slate-400 font-bold uppercase mb-2">臨床ガバナンスと医療法規上の透明性 (XAI)</h5>
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            すい臓（膵尾部など）は便秘や腹部異物影、胃ガスと重なり、臨床現場での読影見落とし率が高い領域です。AIは自動読影エンジンとしてバックグラウンドで診断レポート作成に既に補助証拠としてマーキングを完了、診断エラーの撲滅に貢献します。
                          </p>
                          <button
                            onClick={() => {
                              showToast('PACS見落とし防止AIのログ出力を確認、症例を医療安全センターへ共有しました。');
                            }}
                            className="w-full mt-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl cursor-pointer transition-colors text-center"
                          >
                            見落としなし：膵がん疑いを確認し「精密検査」オーダーへ移行
                          </button>
                        </div>

                      </div>
                    </div>
                  </div>
                )}

              </div>
            </div>
          </motion.div>
          )}

          {/* TAP2: ヒヤリ・ハット (NLP自律解析・Zeroharm化) */}
          {activeTab === 'zeroharm' && (
            <motion.div
              key="zeroharm"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              {/* レポート入力フォーム */}
              <div className="lg:col-span-5 bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-6">
                <div>
                  <h3 className="text-base font-bold text-slate-900">1. ヒヤリ・ハット / インシデント新規提出</h3>
                  <p className="text-xs text-slate-500 leading-relaxed mt-1">
                    現場で起きたミスや不適合を自由記述で提出してください。
                    提出された自由記述は<strong>Zeroharm-AI (NLP解析)</strong>により自律分析され、再発防止策と分類が自動判定されます。
                  </p>
                </div>

                {/* 実際の運用を想定した例題プリセット */}
                <div className="bg-[#F0FAF8] p-4 rounded-xl border border-brand-mint/20 space-y-3">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-mint"></span>
                    <span className="text-[10px] font-bold text-brand-mint uppercase tracking-widest block font-sans">実際の運用を想定した例題プリセット</span>
                  </div>
                  <p className="text-[10.5px] text-slate-500 leading-normal">
                    ボタンをクリックすると、現場でよくあるインシデント例題をワンクリックで入力欄に呼び出し、AI解析を検証できます。
                  </p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setNearMissInput({
                        reporterName: '高橋 看護師',
                        reporterRole: 'NURSE',
                        department: '5F一般病棟（外科）',
                        description: '持続点滴中の患者へのハンプ持続輸注ラインが閉塞したため交換を実施。夜間過密状態において慌ててしまい、隣の別ラインであるドパミンの流量設定器を誤って変更しそうになった。設定開始前にMEDISIS AIのベッドサイドスマート監査が血圧・動態リスクを検知。「ドパミン変更の疑義」がポッドへアラート表示され、寸前で思い留まり未然に事故を防止した。'
                      })}
                      className="text-[11px] text-left bg-white border border-gray-150 hover:border-brand-mint text-gray-700 px-3 py-2 rounded-xl transition-all cursor-pointer shadow-3xs hover:text-brand-mint flex items-center justify-between font-sans font-medium"
                    >
                      <span className="truncate">💡 流量設定変更ミス (外科病棟)</span>
                      <span className="text-[9.5px] text-slate-400 shrink-0">転記する →</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNearMissInput({
                        reporterName: '佐藤 薬剤師',
                        reporterRole: 'PHARMACIST',
                        department: '中央調剤部',
                        description: '腎機能が著しく低下（eGFR 24.5）している高齢患者に対し、他科指示でシスプラチン製剤が標準常用量で処方登録された。通常のシステムチェックを素通りしてしまったが、MEDISIS AIの文脈臨床統計モデルが感知。カルテの直近クレアチニン値との重大な乖離から、安全な50%減量を推奨。即座に疑義照会を医師に行い、重大な腎障害・副作用発現を完全未然に防止できた。'
                      })}
                      className="text-[11px] text-left bg-white border border-gray-150 hover:border-brand-mint text-gray-700 px-3 py-2 rounded-xl transition-all cursor-pointer shadow-3xs hover:text-brand-mint flex items-center justify-between font-sans font-medium"
                    >
                      <span className="truncate">💡 腎不全時の過剰投与 (薬剤部)</span>
                      <span className="text-[9.5px] text-slate-400 shrink-0">転記する →</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNearMissInput({
                        reporterName: '田中 医師',
                        reporterRole: 'DOCTOR',
                        department: '循環器内科',
                        description: '急性大動脈解離による呼吸促迫状態の患者に対し、迅速な挿管のための補助鎮静薬としてプロポフォールを習慣的に指示しかけた。しかし、MEDISIS AIモニターが「急性心筋虚脱および深刻な血圧低下（84/52）」を検知。プロポフォールの全血管拡張作用により心停止を誘発する絶対的危険リスクを全画面アラート。非中枢循環抑制性の適切な薬剤選択へと冷静に是正し、致命的事故を完全未然に回避した。'
                      })}
                      className="text-[11px] text-left bg-white border border-gray-150 hover:border-brand-mint text-gray-700 px-3 py-2 rounded-xl transition-all cursor-pointer shadow-3xs hover:text-brand-mint flex items-center justify-between font-sans font-medium"
                    >
                      <span className="truncate">💡 循環虚脱時の鎮静禁忌 (循環器科)</span>
                      <span className="text-[9.5px] text-slate-400 shrink-0">転記する →</span>
                    </button>
                  </div>
                </div>

                <form onSubmit={submitNearMiss} className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">報告者氏名</label>
                      <input
                        type="text"
                        placeholder="例：高橋 看護師"
                        value={nearMissInput.reporterName}
                        onChange={(e) => setNearMissInput({ ...nearMissInput, reporterName: e.target.value })}
                        className="w-full text-xs border border-slate-200 rounded-lg p-2.5 outline-none focus:border-emerald-400 transition-colors"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">職種</label>
                      <select
                        value={nearMissInput.reporterRole}
                        onChange={(e) => setNearMissInput({ ...nearMissInput, reporterRole: e.target.value as any })}
                        className="w-full text-xs border border-slate-200 rounded-lg p-2.5 outline-none bg-white focus:border-emerald-400 transition-colors"
                      >
                        <option value="DOCTOR">医師 (DOCTOR)</option>
                        <option value="NURSE">看護師 (NURSE)</option>
                        <option value="PHARMACIST">薬剤師 (PHARMACIST)</option>
                        <option value="THERAPIST">療法士 (THERAPIST)</option>
                        <option value="OTHER">その他職員 (OTHER)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">所属病棟 / 診療科</label>
                    <input
                      type="text"
                      placeholder="例：5F一般病棟"
                      value={nearMissInput.department}
                      onChange={(e) => setNearMissInput({ ...nearMissInput, department: e.target.value })}
                      className="w-full text-xs border border-slate-200 rounded-lg p-2.5 outline-none focus:border-emerald-400 transition-colors"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold uppercase mb-1">ヒヤリ・ハットの詳細記述 (自由テキスト形式)</label>
                    <textarea
                      rows={5}
                      placeholder="例：朝の検温時、同性で隣のベッドだった佐藤様の指示書を誤って読み、佐藤（美咲）様の静注ラインを接続しようとした。患者基本バーコードのスキャン時に不一致音が作動したため、誤投与は寸前で回避し、本来の佐藤（陽子）様へ接続した。ベッド割りと名札の再確認が必要。"
                      value={nearMissInput.description}
                      onChange={(e) => setNearMissInput({ ...nearMissInput, description: e.target.value })}
                      className="w-full text-xs border border-slate-200 rounded-lg p-2.5 outline-none focus:border-emerald-400 transition-colors font-sans leading-relaxed"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isAnalyzingNearMiss}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-semibold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    {isAnalyzingNearMiss ? (
                      <>
                        <Activity className="w-4 h-4 animate-spin text-white" />
                        Zeroharm-AI が自由記述文本を高度に自然言語解析中...
                      </>
                    ) : (
                      '医療安全センターへ報告提出 (自律AI解析)'
                    )}
                  </button>
                </form>
              </div>

              {/* レポート一覧とAI分析結果 */}
              <div className="lg:col-span-7 bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-4">
                <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                  <h3 className="text-base font-bold text-slate-900">2. 医療安全対応センター 提出履歴・NLP解析結果</h3>
                  <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-2 py-1 rounded">件数: {nearMissReports.length} 件</span>
                </div>

                <div className="space-y-4 overflow-y-auto max-h-[500px] pr-2">
                  {nearMissReports.length === 0 ? (
                    <div className="text-center py-12 text-slate-400 text-xs">
                      提出されたヒヤリ・ハットレポートはまだありません。
                    </div>
                  ) : (
                    nearMissReports.map((item) => (
                      <div key={item.id} className="border border-slate-100 rounded-xl p-4 hover:border-slate-200 transition-all space-y-3 bg-slate-50/20">
                        <div className="flex justify-between items-start text-xs text-slate-500">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                            <span className="bg-slate-200 px-2 py-0.5 rounded text-[10px] font-mono">{item.reporterRole}</span>
                            <span>{item.reporterName} ({item.department})</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">{new Date(item.dateTime).toLocaleString('ja-JP')}</span>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed font-sans block-quote pl-2.5 border-l-2 border-slate-200">
                          「{item.description}」
                        </p>

                        {/* AI Analysis Overlay */}
                        {item.aiAnalysis && (
                          <div className="bg-emerald-50/40 border border-emerald-100 p-3 rounded-lg space-y-1.5">
                            <div className="flex justify-between items-center text-[10px]">
                              <span className="text-emerald-800 font-bold flex items-center gap-1">
                                <Shield className="w-3.5 h-3.5" />
                                Zeroharm AI 臨床不確実性解析
                              </span>
                              <span className={`px-2 py-0.5 rounded font-bold ${item.aiAnalysis.severity === 'HIGH' ? 'bg-red-100 text-red-700' : item.aiAnalysis.severity === 'MEDIUM' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                                重大度: {item.aiAnalysis.severity}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-700">
                              <span className="font-semibold text-slate-900">不適合カテゴリ: </span>
                              <span className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-100 mr-2 text-slate-600">{item.aiAnalysis.category}</span>
                            </div>
                            <div className="text-[11px] text-slate-600 leading-relaxed">
                              <span className="font-bold text-slate-900 block mt-1 text-[10px]">自律設計された再発防止システムポリシー:</span>
                              {item.aiAnalysis.preventiveStrategy}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAP3: 医療安全センター 監視ログ板 */}
          {activeTab === 'logs' && (
            <motion.div
              key="logs"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm space-y-6"
            >
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-100 pb-4 gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">強制オーバーライド（突破）行動履歴 監査監視コンソール</h3>
                  <p className="text-xs text-slate-500 leading-relaxed mt-1">
                    臨床医がAIのDANGER/ロック警告を強制突破した際のログです（院内医療安全管理委員会・Human-in-the-Loop 責任モデルに基づく法定的証跡）。
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">未処理承認要求:</span>
                  <span className="bg-red-500 text-white font-bold font-mono text-xs px-2.5 py-0.5 rounded-full">
                    {overrideLogs.filter(l => l.status === 'PENDING_REVIEW').length} 件
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                {overrideLogs.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    記録されたオーバーライド履歴はありません。
                  </div>
                ) : (
                  overrideLogs.map((log) => (
                    <div
                      key={log.id}
                      className={`border rounded-xl p-5 hover:bg-slate-50/20 transition-all space-y-4 ${log.status === 'PENDING_REVIEW' ? 'border-amber-200 bg-amber-50/10' : 'border-slate-100 bg-white'}`}
                    >
                      <div className="flex justify-between items-start text-xs">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] bg-slate-900 text-slate-100 rounded px-1.5 py-0.5 font-mono">{log.id}</span>
                            <span className="font-bold text-slate-900">{log.userName} (ID: {log.userId})</span>
                            <span className="text-slate-400">|</span>
                            <span className="text-slate-500">対象患者: <strong className="text-slate-900">{log.patientName} (#{log.patientId})</strong></span>
                          </div>
                          <p className="text-[10px] font-mono text-slate-400">{new Date(log.dateTime).toLocaleString('ja-JP')} 発生</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${log.actionType === 'PRESCRIPTION' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}`}>
                            {log.actionType}
                          </span>
                          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${log.status === 'PENDING_REVIEW' ? 'bg-amber-500 text-white animate-pulse' : 'bg-emerald-500 text-white'}`}>
                            {log.status === 'PENDING_REVIEW' ? '安全委員会事後審査待ち' : '審査承認完了'}
                          </span>
                        </div>
                      </div>

                      {/* アラート内容と、突破理由の対比 */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div className="bg-white/80 p-3 rounded-lg border border-slate-200/60">
                          <span className="text-[10px] text-slate-400 font-bold block mb-1">【遮断されたAIアラート】</span>
                          <span className="font-semibold text-slate-900 block text-red-600">{log.alertTitle}</span>
                          <p className="text-slate-500 text-[11px] mt-1 truncate">{log.details}</p>
                        </div>

                        <div className="bg-slate-900 text-slate-100 p-3 rounded-lg relative overflow-hidden">
                          <span className="text-[10px] text-emerald-400 font-bold block mb-1">【臨床医による強制突破（オーバーライド）理由】</span>
                          <p className="font-medium font-sans leading-relaxed text-[11px] text-slate-200">
                            「{log.overrideReason}」
                          </p>
                          <div className="absolute right-2 bottom-1 text-[8px] font-mono text-slate-500 uppercase tracking-widest">Signed Handshake</div>
                        </div>
                      </div>

                      {log.status === 'PENDING_REVIEW' && (
                        <div className="flex justify-end gap-2 text-xs">
                          <button
                            onClick={() => {
                              const updated = overrideLogs.map(l => l.id === log.id ? { ...l, status: 'REVIEWED' as const } : l);
                              setOverrideLogs(updated);
                              showToast('オーバーライド事案の適合性が電子的に署名・承認されました。');
                            }}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer transition-colors"
                          >
                            臨床監査審理を承認
                          </button>
                          <button
                            onClick={() => {
                              const updated = overrideLogs.map(l => l.id === log.id ? { ...l, status: 'REVIEWED' as const, overrideReason: `[差し戻し・修正指示済] ${l.overrideReason}` } : l);
                              setOverrideLogs(updated);
                              showToast('臨床医へ処方見直し及び、アレルギー監視対策の再入力指示を送付しました。');
                            }}
                            className="px-3 py-1.5 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg cursor-pointer transition-colors"
                          >
                            不認可（要面談・見直し警告）
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {/* TAP4: 技術設計（DDL、スキーマ、アーキテクチャ） */}
          {activeTab === 'techspec' && (
            <motion.div
              key="techspec"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <TechSpec />
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* 3. クリティカルアラートモーダル：致死的 / ロック遮断画面 (DANGERアラート) */}
      <AnimatePresence>
        {criticalLock && auditResult && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          >
            {/* 赤と黒のハイコントラスト Apple/SOS 警告デザイン */}
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-black border border-red-500 rounded-3xl max-w-2xl w-full p-6 md:p-8 text-white relative shadow-2xl space-y-6"
            >
              {/* 強制警告ヘッダー */}
              <div className="flex items-center gap-3 pb-4 border-b border-red-500/30">
                <div className="p-3 bg-red-600 text-white rounded-2xl animate-bounce shadow-lg shadow-red-600/30">
                  <AlertTriangle className="w-8 h-8" />
                </div>
                <div>
                  <span className="text-[10px] uppercase font-mono tracking-widest text-red-400 block font-bold">MEDISIS AI CRITICAL SECURITY LOCK</span>
                  <h2 className="text-lg md:text-xl font-bold tracking-tight text-white leading-tight">
                    {auditResult.title}
                  </h2>
                </div>
              </div>

              {/* 危険性メカニズム説明 (Explainable AI) */}
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs uppercase text-slate-400 font-bold mb-1">1. AIによる臨床危害リスク機序解説 (XAI)</h4>
                  <p className="text-xs md:text-sm text-slate-200 leading-relaxed font-sans bg-slate-950 p-4 rounded-xl border border-slate-900 font-light">
                    {auditResult.explanation}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* エビデンス・ガイドライン */}
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-900">
                    <span className="text-[10px] text-slate-400 font-bold block mb-1">根拠ガイドライン・公的文献:</span>
                    <p className="text-slate-300 font-mono text-[11px] font-medium leading-relaxed">
                      {auditResult.guidelineEvidence}
                    </p>
                  </div>
                  {/* アレルギー交差感受性 */}
                  {auditResult.crossReactiveSubstance && (
                    <div className="bg-slate-950 p-3 rounded-xl border border-slate-900">
                      <span className="text-[10px] text-slate-400 font-bold block mb-1">交差結合（アレルギー感受性）:</span>
                      <p className="text-red-400 font-semibold text-[11px] leading-relaxed">
                        {auditResult.crossReactiveSubstance}
                      </p>
                    </div>
                  )}
                </div>

                {/* 代替推奨のサジェスト */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-900 space-y-2">
                  <span className="text-xs text-emerald-400 font-bold block">2. サイレント・アシスタントが自律サジェストする安全な代替案</span>
                  <ul className="space-y-1.5 text-xs text-slate-300 list-none pl-0">
                    {auditResult.alternativeSuggestions.map((suggestion, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-[11px] leading-relaxed">
                        <span className="text-emerald-400 mt-0.5 shrink-0">✔</span>
                        <span>{suggestion}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* 操作系：回避 or 強制オーバーライド(Human-in-the-Loop) */}
              <div className="pt-4 border-t border-red-500/20 flex flex-col sm:flex-row justify-between items-center gap-4">
                <button
                  onClick={() => {
                    setCriticalLock(false);
                    setAuditResult(null);
                    setNewDrugInput({ drugName: '', genericName: '', dosage: '', route: '', frequency: '' });
                    showToast('処方オーダーが安全に取り消されました。平常（サイレントグリーン）モードに戻ります。');
                  }}
                  className="w-full sm:w-auto px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-xl shadow cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  処方を今すぐ回避・取り消す (安全第一)
                </button>

                <div className="flex gap-2 w-full sm:w-auto">
                  <button
                    onClick={() => setOverrideModalOpen(true)}
                    className="w-full sm:w-auto px-5 py-3 border border-red-500/50 hover:border-red-500 bg-red-500/10 text-red-400 font-semibold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    医師判断で強制突破 (オーバーライド)
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. オーバーライド確証理由入力モーダル */}
      <AnimatePresence>
        {overrideModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-slate-900 border border-slate-800 text-white p-6 rounded-2xl max-w-md w-full space-y-4 shadow-2xl"
            >
              <div className="flex items-center gap-2 text-amber-400">
                <AlertTriangle className="w-6 h-6 animate-pulse" />
                <h3 className="font-bold text-sm">医療上の強制突破（オーバーライド）の理由記述</h3>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                最終責任は人間に帰属（Human-in-the-Loop）するため、AIの警告は強行可能ですが、事後医療安全センターへの監査証跡送信のために「具体的で臨床的な根拠・理由」の署名入力が必須法律事項です。
              </p>

              <div className="space-y-3">
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase mb-1">処方者医師署名</label>
                  <input
                    type="text"
                    value={doctorNameInput}
                    onChange={(e) => setDoctorNameInput(e.target.value)}
                    className="w-full text-xs font-semibold bg-slate-950 border border-slate-800 rounded-lg p-2.5 outline-none text-slate-200"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 uppercase mb-1">強制突破を選択する臨床上の判断理由記述</label>
                  <textarea
                    rows={4}
                    placeholder="例：今回は肺炎に伴う喀痰困難と気管支狭窄が極めて重度であり、感染への即効性を優先。ペニシリン系との交差反応が生じ得るが、看護体制を1対1配備とし、10倍希釈・皮膚テストとアドレナリン即時投与環境（救急カート）配備を担保の上、抗菌管理を続行する。"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    className="w-full text-xs bg-slate-950 border border-slate-800 rounded-lg p-2.5 outline-none text-slate-200 font-sans leading-relaxed"
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 text-xs pt-2">
                <button
                  onClick={() => setOverrideModalOpen(false)}
                  className="px-4 py-2 border border-slate-800 text-slate-400 rounded-lg cursor-pointer hover:text-white"
                >
                  キャンセル
                </button>
                <button
                  onClick={submitOverride}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold cursor-pointer"
                  id="btn-confirm-override"
                >
                  署名、承認ログへ共有して突破
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* フッター */}
      <footer className="bg-slate-900 border-t border-slate-800 text-slate-500 text-[11px] py-6 px-6 text-center space-y-1 mt-auto font-mono">
        <p>© 2026 桑名市総合医療センター AIインシデント対策センター [MEDISIS]. All rights reserved.</p>
        <p className="text-[9px] text-slate-600">サイレント・アシスタント・アーキテクチャ 1.0 (Zeroharm & EHR リアルタイム同期)</p>
      </footer>

    </div>
  );
}
