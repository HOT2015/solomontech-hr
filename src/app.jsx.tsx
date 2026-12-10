import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Calendar,
  HeartHandshake,
  Award,
  History,
  CheckCircle2,
  Users,
  Briefcase,
  FileSpreadsheet,
  ClipboardList,
  UserPlus,
  Search,
  Eye,
  X,
  Copy,
  Check,
  Lock,
  ShieldCheck,
  LogOut,
  Database,
  RotateCcw,
  Upload,
} from 'lucide-react';

// ============================================================================
// 1. 실운영 환경설정 및 기준 상수 정의 (보안 강화 버전)
// ============================================================================
function getEnvVar(key, fallback = '') {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env[key]) {
      return import.meta.env[key];
    }
    if (typeof window !== 'undefined' && window.__ENV__ && window.__ENV__[key]) {
      return window.__ENV__[key];
    }
    if (typeof process !== 'undefined' && process.env && process.env[key]) {
      return process.env[key];
    }
  } catch {
    // ignore
  }
  return fallback;
}

const DEFAULT_SUPABASE_URL = getEnvVar(
  'VITE_SUPABASE_URL',
  'https://delndxnizpahuxxwmvbc.supabase.co'
);
const DEFAULT_SUPABASE_KEY = getEnvVar('VITE_SUPABASE_ANON_KEY', '');

async function hashPasswordSHA256(plainText) {
  const clean = String(plainText || '').trim();
  if (!clean) return '';
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const msgBuffer = new TextEncoder().encode(`SOLOMON_HR_SALT_2026:${clean}`);
      const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return 'sha256:' + hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback if non-HTTPS localhost
  }
  return clean;
}

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const TODAY_STR = getTodayStr();

const SOLOMON_TEAMS = [
  '처리계',
  '정보보안',
  '커머셜운영',
  'JB & 푸본',
  '이비즈',
  'BDP',
  'TMC(서울역)',
  'TMC(여의도)',
];

const SPECIAL_LEAVE_RULES = [
  {
    id: 'PUB-MIL',
    group: 'PUBLIC',
    reason: '공가 (민방위·예비군 훈련)',
    days: 1,
    allowHalf: true,
    note: '소집통지서/필증 기준 사용 (개인 연차에서 차감되지 않고 별도 집계)',
  },
  {
    id: 'HEALTH-CHK',
    group: 'HEALTH',
    reason: '건강검진',
    days: 1,
    allowHalf: true,
    note: '국가/종합 건강검진 (1일 또는 0.5일 선택 · 연차 차감 없음)',
  },
  {
    id: 'COND-MAR-SELF',
    group: 'CONDOLENCE',
    reason: '본인 결혼',
    days: 5,
    allowHalf: false,
    note: '주말·공휴일 제외 5일 부여 (연차 미차감)',
  },
  {
    id: 'COND-MAR-CHILD',
    group: 'CONDOLENCE',
    reason: '자녀 결혼',
    days: 1,
    allowHalf: false,
    note: '1일 부여 (연차 미차감)',
  },
  {
    id: 'COND-BIRTH',
    group: 'CONDOLENCE',
    reason: '배우자 출산',
    days: 10,
    allowHalf: false,
    note: '주말·공휴일 제외 10일 부여 (연차 미차감)',
  },
  {
    id: 'COND-DEATH-PARENT',
    group: 'CONDOLENCE',
    reason: '부모 / 배우자 부모 사망',
    days: 5,
    allowHalf: false,
    note: '주말·공휴일 제외 5일 부여 (연차 미차감)',
  },
  {
    id: 'COND-DEATH-GRAND',
    group: 'CONDOLENCE',
    reason: '조부모 / 외조부모 사망',
    days: 3,
    allowHalf: false,
    note: '주말·공휴일 제외 3일 부여 (연차 미차감)',
  },
];

const SAMPLE_PROOF_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320" viewBox="0 0 640 320">
      <rect width="640" height="320" fill="#f8fafc"/>
      <rect x="24" y="24" width="592" height="272" rx="14" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <text x="48" y="68" font-family="sans-serif" font-size="18" font-weight="bold" fill="#0f172a">[휴일근무 확인 및 시스템 작업 로그 증빙]</text>
      <text x="48" y="106" font-family="sans-serif" font-size="14" fill="#334155">• 작업일자: 2026-11-14 (토) 09:30 ~ 18:00 (인정 1.0일)</text>
      <text x="48" y="136" font-family="sans-serif" font-size="14" fill="#334155">• 작업내용: 현대카드 운영 배치 이관 및 정합성 검증</text>
      <text x="48" y="166" font-family="sans-serif" font-size="14" fill="#334155">• 승인확인: 고객사 현장 PL 확인 완료</text>
      <rect x="48" y="200" width="220" height="36" rx="8" fill="#ecfdf5" stroke="#10b981"/>
      <text x="64" y="223" font-family="sans-serif" font-size="13" font-weight="bold" fill="#047857">✓ 출입·VPN 접속 로그 검증됨</text>
    </svg>`
  );

// ============================================================================
// 2. 날짜·일수·포맷 유틸리티 함수
// ============================================================================
function getAutoContractStatus(startStr, endStr) {
  if (!startStr || !endStr) return '투입';
  if (TODAY_STR < startStr) return '대기';
  if (TODAY_STR > endStr) return '종료';
  return '투입';
}

function getDaysUntil(targetDateStr) {
  if (!targetDateStr) return null;
  const base = new Date(`${TODAY_STR}T00:00:00`);
  const target = new Date(`${targetDateStr}T00:00:00`);
  return Math.round((target - base) / (1000 * 60 * 60 * 24));
}

function calculateBusinessDays(startStr, endStr, unitDays = 1) {
  if (!startStr || !endStr) return 0;
  if (startStr === endStr) {
    const d = new Date(`${startStr}T00:00:00`);
    const day = d.getDay();
    if (day === 0 || day === 6) return 0;
    return unitDays;
  }
  const start = new Date(`${startStr}T00:00:00`);
  const end = new Date(`${endStr}T00:00:00`);
  if (end < start) return 0;
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) count += 1;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function calculateMultiDatesDays(dateList) {
  return (dateList || []).reduce((sum, item) => {
    const d = new Date(`${item.date}T00:00:00`);
    const day = d.getDay();
    if (day === 0 || day === 6) return sum;
    return sum + (Number(item.unit) || 0);
  }, 0);
}

function calculateEndDateExcludingWeekends(startStr, businessDays) {
  if (!startStr || businessDays <= 0) return startStr;
  const cur = new Date(`${startStr}T00:00:00`);
  let remaining = Math.ceil(businessDays);
  while (cur.getDay() === 0 || cur.getDay() === 6) {
    cur.setDate(cur.getDate() + 1);
  }
  remaining -= 1;
  while (remaining > 0) {
    cur.setDate(cur.getDate() + 1);
    const day = cur.getDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return cur.toISOString().slice(0, 10);
}

function formatPhoneNumberInput(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

function normalizeDateStr(raw) {
  const s = String(raw || '').trim().replace(/[./]/g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return '';
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

function parseDelimitedLine(line, delimiter) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function formatKoreanMonthDay(dateStr) {
  if (!dateStr) return '';
  const [, m, d] = dateStr.split('-');
  return `${m}/${d}`;
}

function formatKoreanYearMonthDay(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${y}년 ${Number(m)}월${Number(d)}일`;
}

function calculateContractMM(startStr, endStr) {
  if (!startStr || !endStr) return 1;
  const s = new Date(`${startStr}T00:00:00`);
  const e = new Date(`${endStr}T00:00:00`);
  const diffDays = Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
  return Math.max(1, Math.round(diffDays / 30));
}

function downloadCSV(filename, headers, rows) {
  const escapeCell = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// 경량 Supabase PostgREST + RPC 클라이언트
function createSupabaseRestClient(url, anonKey) {
  const baseUrl = url.replace(/\/$/, '');
  const isPublishableKey = anonKey.startsWith('sb_publishable_');
  const headers = {
    apikey: anonKey,
    'Content-Type': 'application/json',
    ...(isPublishableKey ? {} : { Authorization: `Bearer ${anonKey}` }),
  };

  return {
    async rpc(fnName, params = {}) {
      try {
        const res = await fetch(`${baseUrl}/rest/v1/rpc/${fnName}`, {
          method: 'POST',
          headers,
          body: JSON.stringify(params),
        });
        if (!res.ok) return { data: null, error: { message: await res.text() } };
        return { data: await res.json(), error: null };
      } catch (err) {
        return { data: null, error: { message: err.message } };
      }
    },
    from(table) {
      return {
        select(columns = '*') {
          const filters = [];
          const exec = async () => {
            try {
              const queryParts = [`select=${encodeURIComponent(columns)}`, ...filters];
              const res = await fetch(`${baseUrl}/rest/v1/${table}?${queryParts.join('&')}`, {
                headers,
              });
              if (!res.ok) return { data: null, error: { message: await res.text() } };
              return { data: await res.json(), error: null };
            } catch (err) {
              return { data: null, error: { message: err.message } };
            }
          };
          return {
            eq(col, val) {
              filters.push(`${encodeURIComponent(col)}=eq.${encodeURIComponent(val)}`);
              return { then: (resolve, reject) => exec().then(resolve, reject) };
            },
            then(resolve, reject) {
              return exec().then(resolve, reject);
            },
          };
        },
        async insert(payload) {
          try {
            const res = await fetch(`${baseUrl}/rest/v1/${table}`, {
              method: 'POST',
              headers: { ...headers, Prefer: 'return=representation' },
              body: JSON.stringify(payload),
            });
            if (!res.ok) return { data: null, error: { message: await res.text() } };
            return { data: await res.json(), error: null };
          } catch (err) {
            return { data: null, error: { message: err.message } };
          }
        },
        update(patch) {
          return {
            async eq(col, val) {
              try {
                const res = await fetch(
                  `${baseUrl}/rest/v1/${table}?${encodeURIComponent(col)}=eq.${encodeURIComponent(val)}`,
                  {
                    method: 'PATCH',
                    headers: { ...headers, Prefer: 'return=representation' },
                    body: JSON.stringify(patch),
                  }
                );
                if (!res.ok) return { data: null, error: { message: await res.text() } };
                return { data: await res.json(), error: null };
              } catch (err) {
                return { data: null, error: { message: err.message } };
              }
            },
          };
        },
        delete() {
          return {
            async neq(col, val) {
              try {
                const res = await fetch(
                  `${baseUrl}/rest/v1/${table}?${encodeURIComponent(col)}=neq.${encodeURIComponent(val)}`,
                  {
                    method: 'DELETE',
                    headers,
                  }
                );
                if (!res.ok) return { error: { message: await res.text() } };
                return { error: null };
              } catch (err) {
                return { error: { message: err.message } };
              }
            },
          };
        },
      };
    },
  };
}

// ============================================================================
// 3. 메인 애플리케이션 컴포넌트 (실운영 보안 강화 버전)
// ============================================================================
export default function App() {
  const [dbConfig, setDbConfig] = useState(() => {
    let url = DEFAULT_SUPABASE_URL;
    let key = DEFAULT_SUPABASE_KEY;
    try {
      url = window.localStorage?.getItem('SOLOMON_SUPABASE_URL') || url;
      key = window.localStorage?.getItem('SOLOMON_SUPABASE_KEY') || key;
    } catch {
      // ignore
    }
    return { url, key };
  });

  const supabase = useMemo(() => {
    if (!dbConfig.url || !dbConfig.key) return null;
    return createSupabaseRestClient(dbConfig.url, dbConfig.key);
  }, [dbConfig]);

  const dbConnected = Boolean(supabase);

  const [employees, setEmployees] = useState([]);
  const [contractHistory, setContractHistory] = useState([]);
  const [requests, setRequests] = useState([]);
  const [leaveAdjustments, setLeaveAdjustments] = useState([]);
  const [isLoadingDb, setIsLoadingDb] = useState(false);

  const [authRole, setAuthRole] = useState(() => {
    try {
      const saved = window.sessionStorage?.getItem('SOLOMON_AUTH_ROLE');
      if (saved === 'USER' || saved === 'ADMIN') return saved;
    } catch {
      // ignore
    }
    return 'NONE';
  });
  const [loggedInUserId, setLoggedInUserId] = useState(() => {
    try {
      return window.sessionStorage?.getItem('SOLOMON_AUTH_USER_ID') || null;
    } catch {
      return null;
    }
  });

  const [loginRoleTab, setLoginRoleTab] = useState('USER');
  const [loginForm, setLoginForm] = useState({ name: '', password: '' });
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [userTab, setUserTab] = useState('LEAVE');
  const [adminTab, setAdminTab] = useState('APPROVALS');

  const [toast, setToast] = useState(null);
  const showNotification = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  };

  const [showAdminPwModal, setShowAdminPwModal] = useState(false);
  const [adminPwChangeForm, setAdminPwChangeForm] = useState({
    currentPw: '',
    newPw: '',
    confirmPw: '',
  });
  const [showChangePwModal, setShowChangePwModal] = useState(false);
  const [changePwForm, setChangePwForm] = useState({ currentPw: '', newPw: '', confirmPw: '' });
  const [resetPwTargetEmp, setResetPwTargetEmp] = useState(null);

  const [cancelTargetReq, setCancelTargetReq] = useState(null);
  const [cancelReasonInput, setCancelReasonInput] = useState('');

  const [leaveForm, setLeaveForm] = useState({
    dateMode: 'RANGE',
    subType: '연차 (1일)',
    unitDays: 1,
    startDate: TODAY_STR,
    endDate: TODAY_STR,
    multiDates: [{ date: TODAY_STR, unit: 1 }],
    reason: '',
  });
  const [multiDateDraft, setMultiDateDraft] = useState({ date: TODAY_STR, unit: 0.5 });

  const [condolenceForm, setCondolenceForm] = useState({
    ruleId: 'PUB-MIL',
    customDays: 1,
    startDate: TODAY_STR,
    reason: '',
  });

  const [hwForm, setHwForm] = useState({
    workDate: TODAY_STR,
    days: 1,
    startTime: '09:00',
    endTime: '18:00',
    reason: '',
    proofImage: null,
  });

  const [empSearch, setEmpSearch] = useState('');
  const [empTeamFilter, setEmpTeamFilter] = useState('ALL');
  const [empTypeFilter, setEmpTypeFilter] = useState('ALL');
  const [empStatusFilter, setEmpStatusFilter] = useState('ALL');

  const [projectSearch, setProjectSearch] = useState('');
  const [projectStatusFilter, setProjectStatusFilter] = useState('ALL');
  const [projectRoleFilter, setProjectRoleFilter] = useState('ALL');

  const [ledgerEmployeeFilter, setLedgerEmployeeFilter] = useState('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerCategoryFilter, setLedgerCategoryFilter] = useState('ALL');
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState('ALL');

  const [weeklyReportConfig, setWeeklyReportConfig] = useState({
    selectedDivision: 'ALL',
    prevStart: '2026-11-30',
    prevEnd: '2026-12-06',
    currStart: '2026-12-07',
    currEnd: '2026-12-13',
    cardPrevIssue:
      '○ ITO 외주인력 일일 근태관리(상담관리) 및 보안점검 실시\n○ 현대카드_운영시스템 안정화 대응 & 프로젝트 주간 진척관리',
    cardCurrIssue:
      '○ ITO 외주인력 일일 근태관리(상담관리) 및 보안점검 실시\n○ 현대카드_운영시스템 안정화 대응 & 프로젝트 주간 진척관리',
    ebizPrevIssue: '○ Ebiz 및 BDP 운영 시스템 정기 점검 및 유지보수 대응',
    ebizCurrIssue: '○ Ebiz 및 BDP 신규 요건 분석 및 배포 일정 관리',
  });
  const [copiedWeeklyReport, setCopiedWeeklyReport] = useState(false);

  const [showNewEmpModal, setShowNewEmpModal] = useState(false);
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkDefaultTeam, setBulkDefaultTeam] = useState('처리계');
  const [bulkDefaultEndDate, setBulkDefaultEndDate] = useState('2026-12-31');
  const [isBulkSaving, setIsBulkSaving] = useState(false);

  const [showResetDbConfirm, setShowResetDbConfirm] = useState(false);
  const [resetMode, setResetMode] = useState('LEAVE_ONLY');
  const [showNaverWorksModal, setShowNaverWorksModal] = useState(false);
  const [nwSampleSubject, setNwSampleSubject] = useState(
    '[결재] 신태호 부재 일정 - 연차 1일 2026.12.14 월'
  );
  const [copiedNwScript, setCopiedNwScript] = useState(false);

  const [newEmpForm, setNewEmpForm] = useState({
    employeeCode: '',
    teamName: '처리계',
    name: '',
    rank: '대리',
    phone: '',
    phoneLast4: '',
    employmentType: '정규직',
    vendorName: '솔로몬텍',
    roleType: 'SI',
    currentProject: '',
    contractStart: TODAY_STR,
    contractEnd: '2027-06-30',
    baseLeaveDays: 15,
  });

  const [contractModal, setContractModal] = useState(null);
  const [contractForm, setContractForm] = useState({
    projectName: '',
    roleType: 'SI',
    startDate: '',
    endDate: '',
    baseLeaveDays: 15,
    additionalLeaveDays: 0,
    note: '',
  });

  const [detailEmpId, setDetailEmpId] = useState(null);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileEditForm, setProfileEditForm] = useState({
    id: '',
    name: '',
    rank: '',
    phone: '',
    teamName: '처리계',
    employmentType: '정규직',
    vendorName: '',
    roleType: 'SI',
    currentProject: '',
    contractStart: '',
    contractEnd: '',
    baseLeaveDays: 15,
  });
  const [leaveAdjustForm, setLeaveAdjustForm] = useState({
    actionType: 'ADD',
    days: 1,
    reason: '',
  });

  const [showDbModal, setShowDbModal] = useState(false);
  const [dbConfigForm, setDbConfigForm] = useState(dbConfig);
  const [previewImage, setPreviewImage] = useState(null);

  // ============================================================================
  // 4. DB 매핑 및 권한별 최소 데이터 로드 (로그인 전 데이터 전송 0건!)
  // ============================================================================
  const mapEmpFromDb = useCallback(
    (row) => ({
      id: row.employee_id,
      name: row.name,
      rank: row.rank_title || '',
      phone: row.phone || (row.phone_last4 ? `010-****-${row.phone_last4}` : ''),
      phoneLast4: row.phone_last4,
      teamName: row.team_name || '처리계',
      employmentType: row.employment_type,
      vendorName: row.vendor_name || '',
      roleType: row.role_type || 'SI',
      currentProject: row.current_project || '',
      status: getAutoContractStatus(row.contract_start, row.contract_end),
      contractStart: row.contract_start,
      contractEnd: row.contract_end,
      baseLeaveDays: Number(row.base_leave_days ?? 0),
    }),
    []
  );

  const SAFE_EMP_COLUMNS =
    'employee_id,name,rank_title,phone,phone_last4,team_name,employment_type,vendor_name,role_type,current_project,status,contract_start,contract_end,base_leave_days';

  const mapEmpToDb = (emp, hashedPassword) => ({
    employee_id: emp.id,
    name: emp.name,
    rank_title: emp.rank,
    phone: emp.phone || '',
    phone_last4: emp.phoneLast4,
    password: hashedPassword,
    team_name: emp.teamName || '처리계',
    employment_type: emp.employmentType,
    vendor_name: emp.vendorName,
    role_type: emp.roleType,
    current_project: emp.currentProject,
    status: emp.status,
    contract_start: emp.contractStart,
    contract_end: emp.contractEnd,
    base_leave_days: Number(emp.baseLeaveDays ?? 0),
  });

  const mapContractToDb = (cnt) => ({
    contract_id: cnt.id,
    employee_id: cnt.employeeId,
    project_name: cnt.projectName,
    role_type: cnt.roleType || 'SI',
    start_date: cnt.startDate,
    end_date: cnt.endDate,
    status: cnt.status,
    note: cnt.note || '',
  });

  const mapRequestToDb = (req) => ({
    request_id: req.id,
    employee_id: req.employeeId,
    category: req.category,
    sub_type: req.subType,
    start_date: req.startDate,
    end_date: req.endDate,
    days: Number(req.days),
    work_time: req.workTime || null,
    selected_dates: req.selectedDates || null,
    reason: req.reason || '',
    proof_image_url: req.proofImage || null,
    status: req.status,
  });

  const mapAdjustmentToDb = (adj) => ({
    adjustment_id: adj.id,
    employee_id: adj.employeeId,
    delta: Number(adj.delta),
    reason: adj.reason,
    adjusted_by: adj.adjustedBy || '팀장',
  });

  useEffect(() => {
    if (!supabase || authRole === 'NONE') {
      setEmployees([]);
      setContractHistory([]);
      setRequests([]);
      setLeaveAdjustments([]);
      setIsLoadingDb(false);
      return;
    }

    let cancelled = false;
    setIsLoadingDb(true);

    (async () => {
      if (authRole === 'USER' && loggedInUserId) {
        const [empRes, reqRes, adjRes] = await Promise.all([
          supabase.from('employees').select(SAFE_EMP_COLUMNS).eq('employee_id', loggedInUserId),
          supabase.from('leave_requests').select('*').eq('employee_id', loggedInUserId),
          supabase.from('leave_adjustments').select('*').eq('employee_id', loggedInUserId),
        ]);
        if (cancelled) return;
        if (empRes.data) setEmployees(empRes.data.map(mapEmpFromDb));
        if (reqRes.data) {
          setRequests(
            reqRes.data.map((r) => ({
              id: r.request_id,
              employeeId: r.employee_id,
              category: r.category,
              subType: r.sub_type,
              startDate: r.start_date,
              endDate: r.end_date,
              days: Number(r.days),
              workTime: r.work_time || null,
              selectedDates: r.selected_dates || null,
              reason: r.reason || '',
              proofImage: r.proof_image_url || null,
              status: r.status,
              createdAt: (r.created_at || TODAY_STR).slice(0, 16).replace('T', ' '),
            }))
          );
        }
        if (adjRes.data) {
          setLeaveAdjustments(
            adjRes.data.map((r) => ({
              id: r.adjustment_id,
              employeeId: r.employee_id,
              delta: Number(r.delta),
              reason: r.reason,
              adjustedBy: r.adjusted_by || '팀장',
              createdAt: (r.created_at || TODAY_STR).slice(0, 16).replace('T', ' '),
            }))
          );
        }
        setIsLoadingDb(false);
        return;
      }

      if (authRole === 'ADMIN') {
        const [empRes, cntRes, reqRes, adjRes] = await Promise.all([
          supabase.from('employees').select(SAFE_EMP_COLUMNS),
          supabase.from('contract_histories').select('*'),
          supabase.from('leave_requests').select('*'),
          supabase.from('leave_adjustments').select('*'),
        ]);
        if (cancelled) return;
        if (empRes.data) setEmployees(empRes.data.map(mapEmpFromDb));
        if (cntRes.data) {
          setContractHistory(
            cntRes.data.map((r) => ({
              id: r.contract_id,
              employeeId: r.employee_id,
              projectName: r.project_name,
              roleType: r.role_type || 'SI',
              startDate: r.start_date,
              endDate: r.end_date,
              status: r.status,
              note: r.note || '',
            }))
          );
        }
        if (reqRes.data) {
          setRequests(
            reqRes.data.map((r) => ({
              id: r.request_id,
              employeeId: r.employee_id,
              category: r.category,
              subType: r.sub_type,
              startDate: r.start_date,
              endDate: r.end_date,
              days: Number(r.days),
              workTime: r.work_time || null,
              selectedDates: r.selected_dates || null,
              reason: r.reason || '',
              proofImage: r.proof_image_url || null,
              status: r.status,
              createdAt: (r.created_at || TODAY_STR).slice(0, 16).replace('T', ' '),
            }))
          );
        }
        if (adjRes.data) {
          setLeaveAdjustments(
            adjRes.data.map((r) => ({
              id: r.adjustment_id,
              employeeId: r.employee_id,
              delta: Number(r.delta),
              reason: r.reason,
              adjustedBy: r.adjusted_by || '팀장',
              createdAt: (r.created_at || TODAY_STR).slice(0, 16).replace('T', ' '),
            }))
          );
        }
        setIsLoadingDb(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [supabase, authRole, loggedInUserId, mapEmpFromDb]);

  // 테이블별 선택 초기화
  const handleResetSelectedData = async () => {
    if (resetMode === 'LEAVE_ONLY') {
      if (supabase) {
        const results = await Promise.all([
          supabase.from('leave_adjustments').delete().neq('adjustment_id', '__NONE__'),
          supabase.from('leave_requests').delete().neq('request_id', '__NONE__'),
        ]);
        const firstErr = results.find((r) => r.error)?.error;
        if (firstErr) {
          showNotification(`근태 내역 초기화 실패 (RLS 정책 확인 필요): ${firstErr.message}`, 'error');
          return;
        }
      }
      setRequests([]);
      setLeaveAdjustments([]);
      setShowResetDbConfirm(false);
      showNotification(
        '인원·계약 기본정보는 안전하게 유지하고, 모든 휴가·근태·조정 내역만 0건으로 초기화되었습니다.'
      );
      return;
    }

    if (supabase) {
      const results = await Promise.all([
        supabase.from('leave_adjustments').delete().neq('adjustment_id', '__NONE__'),
        supabase.from('leave_requests').delete().neq('request_id', '__NONE__'),
        supabase.from('contract_histories').delete().neq('contract_id', '__NONE__'),
        supabase.from('employees').delete().neq('employee_id', '__NONE__'),
      ]);
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) {
        showNotification(`DB 초기화 실패 (RLS 정책 확인 필요): ${firstErr.message}`, 'error');
        return;
      }
    }
    setEmployees([]);
    setContractHistory([]);
    setRequests([]);
    setLeaveAdjustments([]);
    setShowResetDbConfirm(false);
    showNotification('모든 인원·계약·근태 데이터가 0건으로 완전히 초기화되었습니다.');
  };

  // ============================================================================
  // 5. 서버(RPC) 기반 보안 로그인 및 비밀번호 변경 핸들러
  // ============================================================================
  const handleUserLogin = async (e) => {
    e.preventDefault();
    if (!supabase) {
      setLoginError('데이터베이스 연결 설정이 필요합니다.');
      return;
    }
    setIsAuthenticating(true);
    setLoginError('');

    const plainPw = loginForm.password.trim();
    const hashedPw = await hashPasswordSHA256(plainPw);

    const { data, error } = await supabase.rpc('verify_employee_login', {
      p_name: loginForm.name.trim(),
      p_password: plainPw,
      p_hashed: hashedPw,
    });

    setIsAuthenticating(false);

    if (error) {
      setLoginError('로그인 검증 중 오류가 발생했습니다. SQL 보안 함수를 확인해 주세요.');
      return;
    }

    const matchedRow = Array.isArray(data) ? data[0] : data;
    if (!matchedRow || !matchedRow.employee_id) {
      setLoginError('성명 또는 비밀번호가 일치하지 않습니다. (초기 비밀번호: 휴대폰 뒷 4자리)');
      return;
    }

    const mappedUser = mapEmpFromDb(matchedRow);
    setEmployees([mappedUser]);
    setAuthRole('USER');
    setLoggedInUserId(mappedUser.id);
    try {
      window.sessionStorage?.setItem('SOLOMON_AUTH_ROLE', 'USER');
      window.sessionStorage?.setItem('SOLOMON_AUTH_USER_ID', mappedUser.id);
    } catch {
      // ignore
    }
    setLoginForm({ name: '', password: '' });
    showNotification(`${mappedUser.name} ${mappedUser.rank}님 환영합니다.`);
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    if (!supabase) {
      setLoginError('데이터베이스 연결 설정이 필요합니다.');
      return;
    }
    setIsAuthenticating(true);
    setLoginError('');

    const plainPw = adminPasswordInput.trim();
    const hashedPw = await hashPasswordSHA256(plainPw);

    const { data, error } = await supabase.rpc('verify_admin_login', {
      p_password: plainPw,
      p_hashed: hashedPw,
    });

    setIsAuthenticating(false);

    if (error) {
      setLoginError('관리자 인증 중 오류가 발생했습니다. SQL 보안 함수를 확인해 주세요.');
      return;
    }

    if (data !== true) {
      setLoginError('팀장(관리자) 비밀번호가 일치하지 않습니다.');
      return;
    }

    setAuthRole('ADMIN');
    setLoggedInUserId(null);
    try {
      window.sessionStorage?.setItem('SOLOMON_AUTH_ROLE', 'ADMIN');
      window.sessionStorage?.removeItem('SOLOMON_AUTH_USER_ID');
    } catch {
      // ignore
    }
    setAdminPasswordInput('');
    showNotification('팀장(관리자) 모드로 로그인되었습니다.');
  };

  const handleChangeAdminPassword = async (e) => {
    e.preventDefault();
    if (!supabase) return;
    if (adminPwChangeForm.newPw.trim().length < 4) {
      showNotification('새 관리자 비밀번호는 4자리 이상 입력해 주세요.', 'error');
      return;
    }
    if (adminPwChangeForm.newPw !== adminPwChangeForm.confirmPw) {
      showNotification('새 비밀번호 확인이 일치하지 않습니다.', 'error');
      return;
    }
    const oldPlain = adminPwChangeForm.currentPw.trim();
    const oldHashed = await hashPasswordSHA256(oldPlain);
    const newHashed = await hashPasswordSHA256(adminPwChangeForm.newPw.trim());

    const { data, error } = await supabase.rpc('change_admin_password', {
      p_old_pw: oldPlain,
      p_old_hashed: oldHashed,
      p_new_hashed: newHashed,
    });

    if (error || data !== true) {
      showNotification('현재 관리자 비밀번호가 일치하지 않습니다.', 'error');
      return;
    }

    setAdminPwChangeForm({ currentPw: '', newPw: '', confirmPw: '' });
    setShowAdminPwModal(false);
    showNotification('팀장(관리자) 비밀번호가 암호화되어 안전하게 변경되었습니다.');
  };

  const handleLogout = () => {
    setAuthRole('NONE');
    setLoggedInUserId(null);
    setEmployees([]);
    setContractHistory([]);
    setRequests([]);
    setLeaveAdjustments([]);
    setLoginError('');
    try {
      window.sessionStorage?.removeItem('SOLOMON_AUTH_ROLE');
      window.sessionStorage?.removeItem('SOLOMON_AUTH_USER_ID');
    } catch {
      // ignore
    }
    showNotification('로그아웃 되었습니다.');
  };

  const currentUser = useMemo(
    () => (loggedInUserId ? employees.find((e) => e.id === loggedInUserId) || null : null),
    [employees, loggedInUserId]
  );

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentUser || !supabase) return;
    if (changePwForm.newPw.trim().length < 4) {
      showNotification('새 비밀번호는 4자리 이상 입력해 주세요.', 'error');
      return;
    }
    if (changePwForm.newPw !== changePwForm.confirmPw) {
      showNotification('새 비밀번호 확인이 일치하지 않습니다.', 'error');
      return;
    }

    const oldPlain = changePwForm.currentPw.trim();
    const oldHashed = await hashPasswordSHA256(oldPlain);
    const { data: verifyData } = await supabase.rpc('verify_employee_login', {
      p_name: currentUser.name,
      p_password: oldPlain,
      p_hashed: oldHashed,
    });
    const verified = Array.isArray(verifyData) ? verifyData[0] : verifyData;
    if (!verified || !verified.employee_id) {
      showNotification('현재 비밀번호가 일치하지 않습니다.', 'error');
      return;
    }

    const nextHashedPw = await hashPasswordSHA256(changePwForm.newPw.trim());
    const { error } = await supabase
      .from('employees')
      .update({ password: nextHashedPw })
      .eq('employee_id', currentUser.id);
    if (error) {
      showNotification(`DB 비밀번호 변경 실패: ${error.message}`, 'error');
      return;
    }

    setChangePwForm({ currentPw: '', newPw: '', confirmPw: '' });
    setShowChangePwModal(false);
    showNotification('비밀번호가 암호화되어 변경되었습니다.');
  };

  const confirmResetEmployeePassword = async () => {
    if (!resetPwTargetEmp) return;
    const resetPlain = resetPwTargetEmp.phoneLast4;
    const resetHashed = await hashPasswordSHA256(resetPlain);
    if (supabase) {
      const { error } = await supabase
        .from('employees')
        .update({ password: resetHashed })
        .eq('employee_id', resetPwTargetEmp.id);
      if (error) {
        showNotification(`DB 비밀번호 초기화 실패: ${error.message}`, 'error');
        return;
      }
    }
    showNotification(
      `${resetPwTargetEmp.name}님의 비밀번호가 초기값(휴대폰 뒷 4자리)으로 초기화되었습니다.`
    );
    setResetPwTargetEmp(null);
  };

  const handleAddMultiDate = () => {
    if (!multiDateDraft.date) return;
    if (leaveForm.multiDates.some((d) => d.date === multiDateDraft.date)) {
      showNotification('이미 추가된 날짜입니다.', 'error');
      return;
    }
    setLeaveForm({
      ...leaveForm,
      multiDates: [...leaveForm.multiDates, { ...multiDateDraft }].sort((a, b) =>
        a.date.localeCompare(b.date)
      ),
    });
  };

  const computedLeaveDays = useMemo(() => {
    if (leaveForm.dateMode === 'MULTI') {
      return calculateMultiDatesDays(leaveForm.multiDates);
    }
    return calculateBusinessDays(
      leaveForm.startDate,
      leaveForm.endDate,
      Number(leaveForm.unitDays) || 1
    );
  }, [leaveForm]);

  const handleLeaveSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    if (computedLeaveDays <= 0) {
      showNotification('주말을 제외한 유효한 휴가 일수가 0일입니다.', 'error');
      return;
    }
    const sortedDates =
      leaveForm.dateMode === 'MULTI'
        ? [...leaveForm.multiDates].sort((a, b) => a.date.localeCompare(b.date))
        : [];
    const startDate =
      leaveForm.dateMode === 'MULTI' ? sortedDates[0]?.date || TODAY_STR : leaveForm.startDate;
    const endDate =
      leaveForm.dateMode === 'MULTI'
        ? sortedDates[sortedDates.length - 1]?.date || TODAY_STR
        : leaveForm.endDate;
    const subTypeLabel =
      leaveForm.dateMode === 'MULTI'
        ? `복수일 휴가 (${sortedDates.length}건 · ${computedLeaveDays}일)`
        : leaveForm.subType;

    const newReq = {
      id: `REQ-${Date.now().toString().slice(-6)}`,
      employeeId: currentUser.id,
      category: 'LEAVE',
      subType: subTypeLabel,
      startDate,
      endDate,
      days: computedLeaveDays,
      selectedDates: leaveForm.dateMode === 'MULTI' ? sortedDates : null,
      reason: leaveForm.reason.trim() || `${subTypeLabel} 신청`,
      status: '대기',
      createdAt: `${TODAY_STR} 15:10`,
    };
    if (supabase) {
      const { error } = await supabase.from('leave_requests').insert([mapRequestToDb(newReq)]);
      if (error) {
        showNotification(`DB 저장 실패: ${error.message}`, 'error');
        return;
      }
    }
    setRequests((prev) => [newReq, ...prev]);
    setLeaveForm({ ...leaveForm, reason: '' });
    setUserTab('HISTORY');
    showNotification(`${subTypeLabel} 신청이 등록되었습니다.`);
  };

  const handleProofFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setHwForm((prev) => ({ ...prev, proofImage: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const handleHolidayWorkSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    const subType = hwForm.days === 0.5 ? '휴일근무(0.5일)' : '휴일근무(1일)';
    const newReq = {
      id: `REQ-${Date.now().toString().slice(-6)}`,
      employeeId: currentUser.id,
      category: 'HOLIDAY_WORK',
      subType,
      startDate: hwForm.workDate,
      endDate: hwForm.workDate,
      days: Number(hwForm.days),
      workTime: `${hwForm.startTime} ~ ${hwForm.endTime}`,
      reason: hwForm.reason.trim(),
      proofImage: hwForm.proofImage || SAMPLE_PROOF_SVG,
      status: '대기',
      createdAt: `${TODAY_STR} 15:12`,
    };
    if (supabase) {
      const { error } = await supabase.from('leave_requests').insert([mapRequestToDb(newReq)]);
      if (error) {
        showNotification(`DB 저장 실패: ${error.message}`, 'error');
        return;
      }
    }
    setRequests((prev) => [newReq, ...prev]);
    setHwForm({ ...hwForm, reason: '', proofImage: null });
    setUserTab('HISTORY');
    showNotification(`휴일근무(+${hwForm.days}일) 승인 요청이 등록되었습니다.`);
  };

  const openCancelRequestModal = (req) => {
    setCancelTargetReq(req);
    setCancelReasonInput('');
  };

  const handleConfirmCancelRequest = async (e) => {
    e.preventDefault();
    if (!cancelTargetReq) return;
    const isPending = cancelTargetReq.status === '대기';
    const nextStatus = isPending ? '취소' : '취소요청';
    const memoText = cancelReasonInput.trim();
    const updatedReason = memoText
      ? `${cancelTargetReq.reason} [취소사유: ${memoText}]`
      : `${cancelTargetReq.reason} [사용자 취소신청]`;

    if (supabase) {
      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: nextStatus,
          reason: updatedReason,
        })
        .eq('request_id', cancelTargetReq.id);
      if (error) {
        showNotification(`DB 취소 처리 실패: ${error.message}`, 'error');
        return;
      }
    }

    setRequests((prev) =>
      prev.map((r) =>
        r.id === cancelTargetReq.id
          ? { ...r, status: nextStatus, reason: updatedReason }
          : r
      )
    );

    if (isPending) {
      showNotification(`결재 대기 중이던 [${cancelTargetReq.subType}] 신청이 즉시 취소되었습니다.`);
    } else {
      showNotification(
        `승인된 [${cancelTargetReq.subType} · ${cancelTargetReq.startDate}] 건의 취소 요청이 팀장에게 접수되었습니다.`
      );
    }
    setCancelTargetReq(null);
    setCancelReasonInput('');
  };

  const employeeStatsMap = useMemo(() => {
    const map = {};
    employees.forEach((emp) => {
      const empReqs = requests.filter((r) => r.employeeId === emp.id);
      const isCountedActive = (status) => status === '승인' || status === '취소요청';

      const usedLeaveDays = empReqs
        .filter((r) => r.category === 'LEAVE' && isCountedActive(r.status))
        .reduce((sum, r) => sum + Number(r.days), 0);

      const pendingLeaveDays = empReqs
        .filter((r) => r.category === 'LEAVE' && r.status === '대기')
        .reduce((sum, r) => sum + Number(r.days), 0);

      const holidayBonusDays = empReqs
        .filter((r) => r.category === 'HOLIDAY_WORK' && isCountedActive(r.status))
        .reduce((sum, r) => sum + Number(r.days), 0);

      const usedCondolenceDays = empReqs
        .filter((r) => r.category === 'CONDOLENCE' && isCountedActive(r.status))
        .reduce((sum, r) => sum + Number(r.days), 0);

      const usedPublicDays = empReqs
        .filter((r) => r.category === 'PUBLIC' && isCountedActive(r.status))
        .reduce((sum, r) => sum + Number(r.days), 0);

      const usedHealthDays = empReqs
        .filter((r) => r.category === 'HEALTH' && isCountedActive(r.status))
        .reduce((sum, r) => sum + Number(r.days), 0);

      const adjustmentTotal = leaveAdjustments
        .filter((a) => a.employeeId === emp.id)
        .reduce((sum, a) => sum + Number(a.delta), 0);

      const totalAvailableDays = Number(emp.baseLeaveDays) + holidayBonusDays + adjustmentTotal;
      const remainingDays = totalAvailableDays - usedLeaveDays;

      map[emp.id] = {
        baseLeaveDays: Number(emp.baseLeaveDays),
        holidayBonusDays,
        adjustmentTotal,
        totalAvailableDays,
        usedLeaveDays,
        pendingLeaveDays,
        usedCondolenceDays,
        usedPublicDays,
        usedHealthDays,
        remainingDays,
      };
    });
    return map;
  }, [employees, requests, leaveAdjustments]);

  const currentUserStats = (currentUser && employeeStatsMap[currentUser.id]) || {
    baseLeaveDays: 0,
    holidayBonusDays: 0,
    adjustmentTotal: 0,
    totalAvailableDays: 0,
    usedLeaveDays: 0,
    pendingLeaveDays: 0,
    usedCondolenceDays: 0,
    usedPublicDays: 0,
    usedHealthDays: 0,
    remainingDays: 0,
  };

  const selectedCondolenceRule = useMemo(
    () => SPECIAL_LEAVE_RULES.find((r) => r.id === condolenceForm.ruleId) || SPECIAL_LEAVE_RULES[0],
    [condolenceForm.ruleId]
  );

  const effectiveSpecialDays = selectedCondolenceRule.allowHalf
    ? Number(condolenceForm.customDays) || 1
    : selectedCondolenceRule.days;

  const computedCondolenceEndDate = useMemo(
    () =>
      effectiveSpecialDays < 1
        ? condolenceForm.startDate
        : calculateEndDateExcludingWeekends(condolenceForm.startDate, effectiveSpecialDays),
    [condolenceForm.startDate, effectiveSpecialDays]
  );

  const handleCondolenceSubmit = async (e) => {
    e.preventDefault();
    if (!condolenceForm.startDate) {
      showNotification('신청 시작일자를 선택해 주세요.', 'error');
      return;
    }
    const groupLabel =
      selectedCondolenceRule.group === 'PUBLIC'
        ? '공가'
        : selectedCondolenceRule.group === 'HEALTH'
        ? '건강검진'
        : '경조휴가';
    const subTypeLabel =
      selectedCondolenceRule.allowHalf && effectiveSpecialDays === 0.5
        ? `${selectedCondolenceRule.reason}(0.5일)`
        : selectedCondolenceRule.reason;

    const newReq = {
      id: `REQ-${Date.now().toString().slice(-6)}`,
      employeeId: currentUser.id,
      category: selectedCondolenceRule.group,
      subType: subTypeLabel,
      startDate: condolenceForm.startDate,
      endDate: computedCondolenceEndDate,
      days: effectiveSpecialDays,
      reason:
        condolenceForm.reason.trim() || `${subTypeLabel} (${effectiveSpecialDays}일 · 연차 미차감)`,
      status: '대기',
      createdAt: `${TODAY_STR} 15:15`,
    };
    if (supabase) {
      const { error } = await supabase.from('leave_requests').insert([mapRequestToDb(newReq)]);
      if (error) {
        showNotification(`DB 저장 실패: ${error.message}`, 'error');
        return;
      }
    }
    setRequests((prev) => [newReq, ...prev]);
    setCondolenceForm({ ...condolenceForm, reason: '' });
    setUserTab('HISTORY');
    showNotification(
      `${groupLabel} [${subTypeLabel} · ${effectiveSpecialDays}일] 신청이 등록되었습니다. (연차 차감 없음)`
    );
  };

  const handleRequestDecision = async (reqId, decision) => {
    const target = requests.find((r) => r.id === reqId);
    if (!target) return;
    const emp = employees.find((e) => e.id === target.employeeId);
    const isCancelReq = target.status === '취소요청';
    const finalStatus = isCancelReq ? (decision === '승인' ? '취소' : '승인') : decision;

    if (supabase) {
      const { error } = await supabase
        .from('leave_requests')
        .update({
          status: finalStatus,
          approved_at: finalStatus === '승인' ? new Date().toISOString() : null,
        })
        .eq('request_id', reqId);
      if (error) {
        showNotification(`DB 상태 변경 실패: ${error.message}`, 'error');
        return;
      }
    }

    setRequests((prev) =>
      prev.map((r) => (r.id === reqId ? { ...r, status: finalStatus } : r))
    );

    if (isCancelReq) {
      if (decision === '승인') {
        showNotification(
          `${emp?.name}님의 [${target.subType} · ${target.startDate}] 취소가 승인되어 일수가 원상 복구되었습니다.`
        );
      } else {
        showNotification(
          `${emp?.name}님의 취소 요청이 반려되어 기존 승인 상태가 유지됩니다.`,
          'error'
        );
      }
      return;
    }

    if (decision === '승인') {
      if (target.category === 'HOLIDAY_WORK') {
        showNotification(
          `${emp?.name}님의 휴일근무가 승인되어 잔여 휴가가 +${target.days}일 증가했습니다.`
        );
      } else if (target.category === 'LEAVE') {
        showNotification(
          `${emp?.name}님의 ${target.subType}(${target.days}일)가 승인 및 차감되었습니다.`
        );
      } else if (target.category === 'PUBLIC' || target.category === 'HEALTH') {
        showNotification(
          `${emp?.name}님의 ${target.subType}(${target.days}일)가 승인되었습니다. (연차 미차감 별도 집계)`
        );
      } else {
        showNotification(
          `${emp?.name}님의 경조휴가(${target.subType}, ${target.days}일)가 승인되었습니다.`
        );
      }
    } else {
      showNotification(`${emp?.name}님의 신청 건이 반려 처리되었습니다.`, 'error');
    }
  };

  const openEmployeeDetailModal = (empId) => {
    const target = employees.find((e) => e.id === empId);
    if (target) {
      setProfileEditForm({
        id: target.id,
        name: target.name,
        rank: target.rank || '대리',
        phone: target.phone || (target.phoneLast4 ? `010-0000-${target.phoneLast4}` : ''),
        teamName: target.teamName || '처리계',
        employmentType: target.employmentType || '정규직',
        vendorName: target.vendorName || '',
        roleType: target.roleType || 'SI',
        currentProject: target.currentProject || '',
        contractStart: target.contractStart || '',
        contractEnd: target.contractEnd || '',
        baseLeaveDays: Number(target.baseLeaveDays ?? 0),
      });
    }
    setIsEditingProfile(false);
    setDetailEmpId(empId);
  };

  const handleCreateEmployee = async (e) => {
    e.preventDefault();
    const digits = newEmpForm.phone.replace(/\D/g, '');
    if (digits.length < 4) {
      showNotification('휴대폰 번호를 정확히 입력해 주세요.', 'error');
      return;
    }
    const cleanName = newEmpForm.name.trim();
    if (employees.some((emp) => emp.name.trim() === cleanName)) {
      showNotification(`이미 등록된 성명(${cleanName})입니다. 동명이인은 성명 뒤에 A 등을 붙여 구분해 주세요.`, 'error');
      return;
    }
    const last4 = digits.slice(-4);
    const customId = newEmpForm.employeeCode.trim().toUpperCase();
    const nextId = customId || `EMP-${String(employees.length + 1).padStart(3, '0')}`;
    if (employees.some((emp) => emp.id.toUpperCase() === nextId)) {
      showNotification(`이미 등록된 사번(${nextId})입니다.`, 'error');
      return;
    }
    const autoStatus = getAutoContractStatus(newEmpForm.contractStart, newEmpForm.contractEnd);
    const hashedPw = await hashPasswordSHA256(last4);

    const newEmp = {
      id: nextId,
      name: cleanName,
      rank: newEmpForm.rank,
      phone: newEmpForm.phone.trim(),
      phoneLast4: last4,
      teamName: newEmpForm.teamName || '처리계',
      employmentType: newEmpForm.employmentType,
      vendorName: newEmpForm.vendorName.trim() || '솔로몬텍',
      roleType: newEmpForm.roleType,
      currentProject: newEmpForm.currentProject.trim(),
      status: autoStatus,
      contractStart: newEmpForm.contractStart,
      contractEnd: newEmpForm.contractEnd,
      baseLeaveDays: Number(newEmpForm.baseLeaveDays) || 0,
    };
    const newCnt = {
      id: `CNT-${Date.now().toString().slice(-5)}`,
      employeeId: nextId,
      projectName: newEmp.currentProject,
      roleType: newEmp.roleType,
      startDate: newEmp.contractStart,
      endDate: newEmp.contractEnd,
      status: autoStatus,
      note: '신규 투입 등록',
    };
    if (supabase) {
      const { error: empErr } = await supabase
        .from('employees')
        .insert([mapEmpToDb(newEmp, hashedPw)]);
      if (empErr) {
        showNotification(`DB 인원 등록 실패: ${empErr.message}`, 'error');
        return;
      }
      await supabase.from('contract_histories').insert([mapContractToDb(newCnt)]);
    }
    setEmployees((prev) => [...prev, newEmp]);
    setContractHistory((prev) => [newCnt, ...prev]);
    setShowNewEmpModal(false);
    setNewEmpForm({
      ...newEmpForm,
      employeeCode: '',
      name: '',
      phone: '',
      phoneLast4: '',
    });
    showNotification(`${newEmp.name} ${newEmp.rank} (${nextId}) 인원이 등록되었습니다.`);
  };

  // ============================================================================
  // 5-1. 개인정보(인원·계약 대장) 엑셀/CSV 일괄 파싱 및 성명(name) 기준 Upsert
  //      (사번이 바뀌어도 성명 기준으로 동일 인물 매칭 + 사번 연쇄 자동 업데이트)
  // ============================================================================
  const BULK_HEADERS = [
    '업무파트',
    '사번',
    '성명',
    '직급',
    '휴대폰번호',
    '채용형태',
    '소속사',
    '투입구분',
    '현재프로젝트',
    '투입일',
    '종료일',
    '기본부여휴가',
  ];

  const downloadBulkTemplateCSV = () => {
    const sampleRows = [
      [
        '처리계',
        'Q12371',
        '홍길동',
        '과장',
        '010-1234-5678',
        '정규직',
        '솔로몬텍',
        'SM',
        '현대카드_운영시스템 유지보수',
        '2026-01-01',
        '2026-12-31',
        '15',
      ],
      [
        '이비즈',
        '',
        '김철수',
        '차장',
        '010-9876-4321',
        '프리랜서',
        '솔로몬텍',
        'SI',
        '현대카드_차세대 웹 구축',
        '2026-03-01',
        '2026-11-30',
        '11',
      ],
    ];
    downloadCSV(`솔로몬텍_인원일괄등록_빈양식.csv`, BULK_HEADERS, sampleRows);
    showNotification('인원 일괄등록 빈 표준 양식(CSV)이 다운로드되었습니다.');
  };

  const downloadCurrentEmployeesForBulkEditCSV = () => {
    if (employees.length === 0) {
      downloadBulkTemplateCSV();
      return;
    }
    const rows = employees.map((emp) => [
      emp.teamName || '처리계',
      emp.id,
      emp.name,
      emp.rank,
      emp.phone,
      emp.employmentType,
      emp.vendorName,
      emp.roleType,
      emp.currentProject,
      emp.contractStart,
      emp.contractEnd,
      emp.baseLeaveDays,
    ]);
    downloadCSV(`솔로몬텍_현재인원전체_일괄수정용_${TODAY_STR}.csv`, BULK_HEADERS, rows);
    showNotification(
      `현재 등록된 인원 ${employees.length}명 전체 명단이 일괄 수정용 양식(CSV)으로 다운로드되었습니다.`
    );
  };

  const handleBulkFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const buffer = evt.target?.result;
      if (!buffer) return;
      let text = new TextDecoder('utf-8').decode(buffer);
      if (text.includes('\uFFFD')) {
        try {
          text = new TextDecoder('euc-kr').decode(buffer);
        } catch {
          // ignore
        }
      }
      setBulkRawText(text.replace(/^\uFEFF/, ''));
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const parsedBulkPreview = useMemo(() => {
    const lines = bulkRawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [];

    // 성명(중복 없는 고유 키)으로 기존 직원 매핑
    const existingByNameMap = new Map(employees.map((e) => [e.name.trim(), e]));
    const reservedIds = new Set(employees.map((e) => e.id.toUpperCase()));
    const seenNamesInFile = new Set();
    const seenIdsInFile = new Set();
    let autoSeq = employees.length + 1;

    const getNextAutoId = () => {
      let candidate = `EMP-${String(autoSeq).padStart(3, '0')}`;
      while (reservedIds.has(candidate) || seenIdsInFile.has(candidate)) {
        autoSeq += 1;
        candidate = `EMP-${String(autoSeq).padStart(3, '0')}`;
      }
      seenIdsInFile.add(candidate);
      autoSeq += 1;
      return candidate;
    };

    const rows = [];
    lines.forEach((line, idx) => {
      const delimiter = line.includes('\t') ? '\t' : ',';
      const cols = parseDelimitedLine(line, delimiter);

      if (
        idx === 0 &&
        cols.some((c) => ['성명', '이름', '사번', '업무파트', '휴대폰번호'].includes(c.replace(/\s/g, '')))
      ) {
        return;
      }

      const rawTeam = cols[0] || '';
      const teamName = SOLOMON_TEAMS.includes(rawTeam) ? rawTeam : rawTeam || bulkDefaultTeam;
      const rawId = (cols[1] || '').toUpperCase().trim();
      const name = (cols[2] || '').trim();
      const rank = (cols[3] || '대리').trim();
      const phone = formatPhoneNumberInput(cols[4] || '');
      const digits = phone.replace(/\D/g, '');
      const last4 = digits.slice(-4);
      const rawType = (cols[5] || '').trim();
      const employmentType = ['정규직', '계약직(개인)', '프리랜서', '협력사'].includes(rawType)
        ? rawType
        : rawType || '정규직';
      const vendorName = (cols[6] || '솔로몬텍').trim();
      const rawRole = (cols[7] || 'SI').toUpperCase().trim();
      const roleType = rawRole === 'SM' ? 'SM' : 'SI';
      const currentProject = (cols[8] || '미배정').trim();
      const contractStart = normalizeDateStr(cols[9]) || TODAY_STR;
      const contractEnd = normalizeDateStr(cols[10]) || bulkDefaultEndDate;
      const baseLeaveDays = Number(cols[11]) || 0;

      const matchedExisting = name ? existingByNameMap.get(name) : null;
      const isUpdate = Boolean(matchedExisting);
      const oldId = matchedExisting ? matchedExisting.id : null;

      const errors = [];
      if (!name) errors.push('성명 누락');
      if (digits.length < 4) errors.push('휴대폰 4자리 이상 필요');
      if (name && seenNamesInFile.has(name)) errors.push(`파일 내 중복 성명(${name})`);
      if (rawId && seenIdsInFile.has(rawId)) errors.push(`파일 내 중복 사번(${rawId})`);
      if (
        rawId &&
        reservedIds.has(rawId) &&
        (!matchedExisting || matchedExisting.id.toUpperCase() !== rawId)
      ) {
        errors.push(`타 인원이 사용 중인 사번(${rawId})`);
      }

      let finalId = rawId || oldId || '-';
      if (errors.length === 0) {
        seenNamesInFile.add(name);
        if (rawId) {
          seenIdsInFile.add(rawId);
          finalId = rawId;
        } else if (oldId) {
          seenIdsInFile.add(oldId.toUpperCase());
          finalId = oldId;
        } else {
          finalId = getNextAutoId();
        }
      }

      const idChanged = Boolean(isUpdate && oldId && finalId !== oldId);
      const status = getAutoContractStatus(contractStart, contractEnd);

      rows.push({
        rowNum: idx + 1,
        valid: errors.length === 0,
        isUpdate,
        oldId,
        idChanged,
        errorMsg: errors.join(', '),
        emp: {
          id: finalId,
          name,
          rank,
          phone,
          phoneLast4: last4,
          teamName,
          employmentType,
          vendorName,
          roleType,
          currentProject,
          status,
          contractStart,
          contractEnd,
          baseLeaveDays,
        },
      });
    });

    return rows;
  }, [bulkRawText, employees, bulkDefaultTeam, bulkDefaultEndDate]);

  const validBulkRows = useMemo(
    () => parsedBulkPreview.filter((r) => r.valid),
    [parsedBulkPreview]
  );
  const bulkNewCount = useMemo(
    () => validBulkRows.filter((r) => !r.isUpdate).length,
    [validBulkRows]
  );
  const bulkUpdateCount = useMemo(
    () => validBulkRows.filter((r) => r.isUpdate).length,
    [validBulkRows]
  );

  const handleConfirmBulkUpload = async () => {
    if (validBulkRows.length === 0) {
      showNotification('등록 또는 수정할 유효한 행이 없습니다.', 'error');
      return;
    }
    setIsBulkSaving(true);

    const newRows = validBulkRows.filter((r) => !r.isUpdate);
    const updateRows = validBulkRows.filter((r) => r.isUpdate);
    const nowStamp = Date.now().toString().slice(-5);

    const newContracts = newRows.map((r, idx) => ({
      id: `CNT-${nowStamp}-${idx + 1}`,
      employeeId: r.emp.id,
      projectName: r.emp.currentProject,
      roleType: r.emp.roleType,
      startDate: r.emp.contractStart,
      endDate: r.emp.contractEnd,
      status: r.emp.status,
      note: '엑셀/CSV 일괄 신규 등록',
    }));

    if (supabase) {
      // 1) 신규 인원 INSERT
      if (newRows.length > 0) {
        const dbInsertPayloads = await Promise.all(
          newRows.map(async (r) => {
            const hashed = await hashPasswordSHA256(r.emp.phoneLast4);
            return mapEmpToDb(r.emp, hashed);
          })
        );
        const { error: insertErr } = await supabase.from('employees').insert(dbInsertPayloads);
        if (insertErr) {
          setIsBulkSaving(false);
          showNotification(`DB 신규 일괄 등록 실패: ${insertErr.message}`, 'error');
          return;
        }
        await supabase.from('contract_histories').insert(newContracts.map(mapContractToDb));
      }

      // 2) 기존 인원 UPDATE (성명 매칭 · 사번이 바뀐 경우 연관 테이블 사번까지 자동 이관!)
      for (const r of updateRows) {
        const targetOldId = r.oldId || r.emp.id;
        const { error: updErr } = await supabase
          .from('employees')
          .update({
            employee_id: r.emp.id,
            name: r.emp.name,
            rank_title: r.emp.rank,
            phone: r.emp.phone,
            phone_last4: r.emp.phoneLast4,
            team_name: r.emp.teamName,
            employment_type: r.emp.employmentType,
            vendor_name: r.emp.vendorName,
            role_type: r.emp.roleType,
            current_project: r.emp.currentProject,
            contract_start: r.emp.contractStart,
            contract_end: r.emp.contractEnd,
            status: r.emp.status,
            base_leave_days: Number(r.emp.baseLeaveDays) || 0,
          })
          .eq('employee_id', targetOldId);

        if (updErr) {
          setIsBulkSaving(false);
          showNotification(
            `DB 기존 인원(${r.emp.name}) 업데이트 실패: ${updErr.message}`,
            'error'
          );
          return;
        }

        // 사번이 바뀐 경우 기존 계약/휴가/조정 내역의 사번도 새 사번으로 연쇄 동기화
        if (r.idChanged && targetOldId !== r.emp.id) {
          await Promise.all([
            supabase
              .from('contract_histories')
              .update({ employee_id: r.emp.id })
              .eq('employee_id', targetOldId),
            supabase
              .from('leave_requests')
              .update({ employee_id: r.emp.id })
              .eq('employee_id', targetOldId),
            supabase
              .from('leave_adjustments')
              .update({ employee_id: r.emp.id })
              .eq('employee_id', targetOldId),
          ]);
        }
      }
    }

    const updateByOldIdMap = new Map(updateRows.map((r) => [r.oldId || r.emp.id, r]));
    setEmployees((prev) => {
      const updatedPrev = prev.map((existing) =>
        updateByOldIdMap.has(existing.id) ? updateByOldIdMap.get(existing.id).emp : existing
      );
      return [...updatedPrev, ...newRows.map((r) => r.emp)];
    });

    // 사번 변경된 기존 인원의 로컬 상태 이력도 새 사번으로 동기화
    const idChangeMap = new Map(
      updateRows.filter((r) => r.idChanged).map((r) => [r.oldId, r.emp.id])
    );
    if (idChangeMap.size > 0) {
      setContractHistory((prev) =>
        prev.map((c) =>
          idChangeMap.has(c.employeeId) ? { ...c, employeeId: idChangeMap.get(c.employeeId) } : c
        )
      );
      setRequests((prev) =>
        prev.map((req) =>
          idChangeMap.has(req.employeeId)
            ? { ...req, employeeId: idChangeMap.get(req.employeeId) }
            : req
        )
      );
      setLeaveAdjustments((prev) =>
        prev.map((adj) =>
          idChangeMap.has(adj.employeeId)
            ? { ...adj, employeeId: idChangeMap.get(adj.employeeId) }
            : adj
        )
      );
    }

    if (newContracts.length > 0) {
      setContractHistory((prev) => [...newContracts, ...prev]);
    }

    setIsBulkSaving(false);
    setBulkRawText('');
    setShowBulkUploadModal(false);
    showNotification(
      `일괄 반영 완료! (신규 등록 ${bulkNewCount}명 / 기존 정보 수정 ${bulkUpdateCount}명)`
    );
  };

  const handleSaveEmployeeProfile = async (e) => {
    e.preventDefault();
    const oldEmp = employees.find((item) => item.id === detailEmpId);
    if (!oldEmp) return;
    const nextId = profileEditForm.id.trim().toUpperCase();
    const nextName = profileEditForm.name.trim();
    if (!nextId || !nextName) {
      showNotification('사번과 성명은 필수입니다.', 'error');
      return;
    }
    if (nextId !== oldEmp.id && employees.some((item) => item.id.toUpperCase() === nextId)) {
      showNotification(`이미 존재하는 사번(${nextId})입니다.`, 'error');
      return;
    }
    if (nextName !== oldEmp.name && employees.some((item) => item.name.trim() === nextName)) {
      showNotification(`이미 존재하는 성명(${nextName})입니다.`, 'error');
      return;
    }
    const digits = profileEditForm.phone.replace(/\D/g, '');
    if (digits.length < 4) {
      showNotification('휴대폰 번호를 4자리 이상 입력해 주세요.', 'error');
      return;
    }
    const cleanPhone4 = digits.slice(-4);
    const formattedPhone = profileEditForm.phone.trim();
    const nextProject = profileEditForm.currentProject.trim();
    const nextRoleType = profileEditForm.roleType || 'SI';
    const nextStart = profileEditForm.contractStart;
    const nextEnd = profileEditForm.contractEnd;
    const nextStatus = getAutoContractStatus(nextStart, nextEnd);
    const nextBaseLeave = Number(profileEditForm.baseLeaveDays) || 0;

    if (supabase) {
      const { error } = await supabase
        .from('employees')
        .update({
          employee_id: nextId,
          name: nextName,
          rank_title: profileEditForm.rank,
          phone: formattedPhone,
          phone_last4: cleanPhone4,
          team_name: profileEditForm.teamName,
          employment_type: profileEditForm.employmentType,
          vendor_name: profileEditForm.vendorName.trim(),
          role_type: nextRoleType,
          current_project: nextProject,
          contract_start: nextStart,
          contract_end: nextEnd,
          status: nextStatus,
          base_leave_days: nextBaseLeave,
        })
        .eq('employee_id', oldEmp.id);
      if (error) {
        showNotification(`DB 수정 실패: ${error.message}`, 'error');
        return;
      }

      if (nextId !== oldEmp.id) {
        await Promise.all([
          supabase
            .from('contract_histories')
            .update({ employee_id: nextId })
            .eq('employee_id', oldEmp.id),
          supabase
            .from('leave_requests')
            .update({ employee_id: nextId })
            .eq('employee_id', oldEmp.id),
          supabase
            .from('leave_adjustments')
            .update({ employee_id: nextId })
            .eq('employee_id', oldEmp.id),
        ]);
      }
    }

    setEmployees((prev) =>
      prev.map((item) =>
        item.id === oldEmp.id
          ? {
              ...item,
              id: nextId,
              name: nextName,
              rank: profileEditForm.rank,
              phone: formattedPhone,
              phoneLast4: cleanPhone4,
              teamName: profileEditForm.teamName,
              employmentType: profileEditForm.employmentType,
              vendorName: profileEditForm.vendorName.trim(),
              roleType: nextRoleType,
              currentProject: nextProject,
              contractStart: nextStart,
              contractEnd: nextEnd,
              status: nextStatus,
              baseLeaveDays: nextBaseLeave,
            }
          : item
      )
    );

    let syncedFirstContract = false;
    setContractHistory((prev) =>
      prev.map((c) => {
        if (c.employeeId !== oldEmp.id) return c;
        if (!syncedFirstContract) {
          syncedFirstContract = true;
          return {
            ...c,
            employeeId: nextId,
            projectName: nextProject,
            roleType: nextRoleType,
            startDate: nextStart,
            endDate: nextEnd,
            status: nextStatus,
          };
        }
        return { ...c, employeeId: nextId };
      })
    );

    if (nextId !== oldEmp.id) {
      setRequests((prev) =>
        prev.map((r) => (r.employeeId === oldEmp.id ? { ...r, employeeId: nextId } : r))
      );
      setLeaveAdjustments((prev) =>
        prev.map((a) => (a.employeeId === oldEmp.id ? { ...a, employeeId: nextId } : a))
      );
      setDetailEmpId(nextId);
    }
    setIsEditingProfile(false);
    showNotification(`${nextName}님의 전체 인적·계약·휴가 정보가 수정되었습니다.`);
  };

  const handleLeaveAdjustmentSubmit = async (e) => {
    e.preventDefault();
    const emp = employees.find((item) => item.id === detailEmpId);
    if (!emp) return;
    const mag = Math.abs(Number(leaveAdjustForm.days)) || 0;
    if (mag <= 0) return;
    const delta = leaveAdjustForm.actionType === 'SUB' ? -mag : mag;
    const newAdj = {
      id: `ADJ-${Date.now().toString().slice(-6)}`,
      employeeId: emp.id,
      delta,
      reason: leaveAdjustForm.reason.trim(),
      adjustedBy: '팀장',
      createdAt: `${TODAY_STR} 15:20`,
    };
    if (supabase) {
      const { error } = await supabase
        .from('leave_adjustments')
        .insert([mapAdjustmentToDb(newAdj)]);
      if (error) {
        showNotification(`DB 조정 저장 실패: ${error.message}`, 'error');
        return;
      }
    }
    setLeaveAdjustments((prev) => [newAdj, ...prev]);
    setLeaveAdjustForm({ actionType: 'ADD', days: 1, reason: '' });
    showNotification(
      `${emp.name}님의 휴가가 ${delta >= 0 ? `+${delta}일 지급` : `${delta}일 차감`} 반영되었습니다.`
    );
  };

  const openContractActionModal = (emp, mode) => {
    setContractModal({ emp, mode });
    setContractForm({
      projectName: emp.currentProject,
      roleType: emp.roleType || 'SI',
      startDate: mode === 'EXTEND' ? emp.contractEnd : emp.contractStart,
      endDate: emp.contractEnd,
      baseLeaveDays: emp.baseLeaveDays,
      additionalLeaveDays: 0,
      note: mode === 'EXTEND' ? '계약 기간 연장' : '프로젝트 및 계약 정보 수정',
    });
  };

  const handleSaveContractAction = async (e) => {
    e.preventDefault();
    if (!contractModal) return;
    const { emp, mode } = contractModal;
    const autoStatus = getAutoContractStatus(contractForm.startDate, contractForm.endDate);
    const nextBaseLeave =
      mode === 'EXTEND'
        ? Number(emp.baseLeaveDays) + (Number(contractForm.additionalLeaveDays) || 0)
        : Number(contractForm.baseLeaveDays) || 0;

    if (supabase) {
      const { error } = await supabase
        .from('employees')
        .update({
          current_project: contractForm.projectName.trim(),
          role_type: contractForm.roleType,
          contract_start: contractForm.startDate,
          contract_end: contractForm.endDate,
          status: autoStatus,
          base_leave_days: nextBaseLeave,
        })
        .eq('employee_id', emp.id);
      if (error) {
        showNotification(`DB 계약 수정 실패: ${error.message}`, 'error');
        return;
      }
    }

    setEmployees((prev) =>
      prev.map((item) =>
        item.id === emp.id
          ? {
              ...item,
              currentProject: contractForm.projectName.trim(),
              roleType: contractForm.roleType,
              contractStart: contractForm.startDate,
              contractEnd: contractForm.endDate,
              status: autoStatus,
              baseLeaveDays: nextBaseLeave,
            }
          : item
      )
    );

    if (mode === 'EXTEND') {
      const newCnt = {
        id: `CNT-${Date.now().toString().slice(-5)}`,
        employeeId: emp.id,
        projectName: contractForm.projectName.trim(),
        roleType: contractForm.roleType,
        startDate: contractForm.startDate,
        endDate: contractForm.endDate,
        status: autoStatus,
        note: contractForm.note.trim() || '계약 연장',
      };
      if (supabase) {
        await supabase.from('contract_histories').insert([mapContractToDb(newCnt)]);
      }
      setContractHistory((prev) => [newCnt, ...prev]);
    }

    setContractModal(null);
    showNotification(`${emp.name}님의 계약 및 프로젝트 정보가 반영되었습니다.`);
  };

  const handleSaveDbConfig = (e) => {
    e.preventDefault();
    const url = dbConfigForm.url.trim();
    const key = dbConfigForm.key.trim();
    if (!url || !key) return;
    try {
      window.localStorage?.setItem('SOLOMON_SUPABASE_URL', url);
      window.localStorage?.setItem('SOLOMON_SUPABASE_KEY', key);
    } catch {
      // ignore
    }
    setDbConfig({ url, key });
    setShowDbModal(false);
    showNotification('Supabase PostgreSQL 실DB에 연결되었습니다.');
  };

  const parseNaverWorksMailSubject = (rawLine) => {
    const clean = rawLine.trim();
    const match = clean.match(
      /\[(결재|완료)\]\s*([가-힣A-Za-z]{2,8})\s+부재\s*일정\s*-\s*(연차|반차|경조|공가)\s*([0-9.]+)일\s+(\d{4})[.\-/](\d{2})[.\-/](\d{2})(?:\s*[가-힣])?(?:\s*\((오전|오후))?/
    );
    if (!match) return null;
    const [, mailState, empName, leaveKind, daysStr, yyyy, mm, dd, halfSlot] = match;
    const days = Number(daysStr) || 1;
    const dateStr = `${yyyy}-${mm}-${dd}`;
    let subType = `${leaveKind} (${days}일)`;
    if (days === 0.5) {
      subType = halfSlot === '오전' ? '오전반차 (0.5일)' : '오후반차 (0.5일)';
    }
    return {
      mailState,
      empName,
      subType,
      days,
      dateStr,
      status: mailState === '완료' ? '승인' : '대기',
    };
  };

  const handleSimulateNaverWorksWebhook = async (e) => {
    e.preventDefault();
    const parsed = parseNaverWorksMailSubject(nwSampleSubject);
    if (!parsed) {
      showNotification(
        '메일 제목 형식을 인식하지 못했습니다. 예: [결재] 신태호 부재 일정 - 연차 1일 2026.12.14 월',
        'error'
      );
      return;
    }
    const matchedEmp = employees.find((emp) => emp.name === parsed.empName);
    if (!matchedEmp) {
      showNotification(
        `인원 대장에 '${parsed.empName}' 직원이 없습니다. 먼저 인원 대장에 등록해 주세요.`,
        'error'
      );
      return;
    }
    const newReq = {
      id: `NW-${Date.now().toString().slice(-6)}`,
      employeeId: matchedEmp.id,
      category: 'LEAVE',
      subType: parsed.subType,
      startDate: parsed.dateStr,
      endDate: parsed.dateStr,
      days: parsed.days,
      reason: `[네이버웍스 자동수신] ${nwSampleSubject.trim()}`,
      status: parsed.status,
      createdAt: `${TODAY_STR} 15:25`,
    };
    if (supabase) {
      const { error } = await supabase.from('leave_requests').insert([mapRequestToDb(newReq)]);
      if (error) {
        showNotification(`DB 자동 저장 실패: ${error.message}`, 'error');
        return;
      }
    }
    setRequests((prev) => [newReq, ...prev]);
    showNotification(
      `[자동수신 완료] ${matchedEmp.name} · ${parsed.subType} · ${parsed.dateStr} (${parsed.status})`
    );
  };

  const naverWorksAppsScriptCode = useMemo(() => {
    const targetUrl = dbConfig.url || 'https://delndxnizpahuxxwmvbc.supabase.co';
    const targetKey = dbConfig.key || '여기에_SUPABASE_PUBLISHABLE_KEY_입력';
    return `// [Google Apps Script] 네이버웍스 실제 결재 메일 자동전달 → Supabase 자동 등록 스크립트
const SUPABASE_URL = '${targetUrl}';
const SUPABASE_KEY = '${targetKey}';

function syncNaverWorksLeaveMails() {
  const threads = GmailApp.search('is:unread subject:"부재 일정"');
  if (!threads.length) return;

  const empRes = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/employees?select=employee_id,name', {
    headers: { apikey: SUPABASE_KEY }
  });
  const empList = JSON.parse(empRes.getContentText());
  const nameToId = {};
  empList.forEach(e => { nameToId[e.name.trim()] = e.employee_id; });

  threads.forEach(thread => {
    thread.getMessages().forEach(msg => {
      if (!msg.isUnread()) return;
      const subject = msg.getSubject();
      const m = subject.match(/\\[(결재|완료)\\]\\s*([가-힣A-Za-z]{2,8})\\s+부재\\s*일정\\s*-\\s*([^\\d]+?)\\s*([0-9.]+)일\\s+(\\d{4})[.\\-/](\\d{2})[.\\-/](\\d{2})(?:\\s*[가-힣])?(?:\\s*~\\s*(\\d{4})[.\\-/](\\d{2})[.\\-/](\\d{2}))?(?:.*?\\((오전|오후))?/);
      if (m) {
        const [, state, name, rawKind, daysStr, y1, m1, d1, y2, m2, d2, slot] = m;
        const empId = nameToId[name];
        if (empId) {
          const kind = rawKind.trim();
          const days = Number(daysStr) || 1;
          const startDate = y1 + '-' + m1 + '-' + d1;
          const endDate = (y2 && m2 && d2) ? (y2 + '-' + m2 + '-' + d2) : startDate;
          let category = 'LEAVE';
          if (kind.includes('경조') || kind.includes('결혼') || kind.includes('출산') || kind.includes('사망')) category = 'CONDOLENCE';
          else if (kind.includes('공가') || kind.includes('예비군') || kind.includes('민방위')) category = 'PUBLIC';
          else if (kind.includes('검진')) category = 'HEALTH';
          const subType = days === 0.5 ? (slot === '오전' ? '오전반차 (0.5일)' : '오후반차 (0.5일)') : kind + ' (' + days + '일)';
          const payload = {
            request_id: 'NW-' + Date.now() + '-' + Math.floor(Math.random() * 100),
            employee_id: empId,
            category: category,
            sub_type: subType,
            start_date: startDate,
            end_date: endDate,
            days: days,
            reason: '[네이버웍스 자동수신] ' + subject,
            status: state === '완료' ? '승인' : '대기'
          };
          UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/leave_requests', {
            method: 'post',
            contentType: 'application/json',
            headers: { apikey: SUPABASE_KEY, Prefer: 'return=minimal' },
            payload: JSON.stringify(payload)
          });
          msg.markRead();
        }
      }
    });
  });
}`;
  }, [dbConfig]);

  const exportEmployeesCSV = () => {
    const headers = [
      '업무파트',
      '사번',
      '성명',
      '직급',
      '휴대폰번호',
      '채용형태',
      '소속사',
      '구분',
      '현재프로젝트',
      '상태',
      '투입일',
      '종료일',
      '기본부여',
      '휴일가산',
      '팀장조정',
      '사용연차',
      '잔여휴가',
      '경조휴가',
      '공가',
      '건강검진',
    ];
    const rows = filteredEmployees.map((emp) => {
      const st = employeeStatsMap[emp.id];
      return [
        emp.teamName || '처리계',
        emp.id,
        emp.name,
        emp.rank,
        emp.phone,
        emp.employmentType,
        emp.vendorName,
        emp.roleType,
        emp.currentProject,
        emp.status,
        emp.contractStart,
        emp.contractEnd,
        st.baseLeaveDays,
        st.holidayBonusDays,
        st.adjustmentTotal,
        st.usedLeaveDays,
        st.remainingDays,
        st.usedCondolenceDays,
        st.usedPublicDays,
        st.usedHealthDays,
      ];
    });
    downloadCSV(`솔로몬텍_인력_휴가정산대장_${TODAY_STR}.csv`, headers, rows);
    showNotification('인력 및 휴가 정산 엑셀(CSV)이 다운로드되었습니다.');
  };

  const exportLedgerCSV = () => {
    const headers = [
      '신청ID',
      '업무파트',
      '성명',
      '채용형태',
      '신청구분',
      '세부유형',
      '시작일',
      '종료일',
      '일수',
      '근무시간',
      '사유',
      '승인상태',
      '신청일시',
    ];
    const rows = filteredLedger.map((req) => {
      const emp = employees.find((e) => e.id === req.employeeId);
      const catLabel =
        req.category === 'LEAVE'
          ? '일반휴가'
          : req.category === 'CONDOLENCE'
          ? '경조휴가'
          : req.category === 'PUBLIC'
          ? '공가'
          : req.category === 'HEALTH'
          ? '건강검진'
          : '휴일근무';
      return [
        req.id,
        emp?.teamName || '',
        emp?.name || req.employeeId,
        emp?.employmentType || '',
        catLabel,
        req.subType,
        req.startDate,
        req.endDate,
        req.days,
        req.workTime || '-',
        req.reason,
        req.status,
        req.createdAt,
      ];
    });
    const selectedEmpName =
      ledgerEmployeeFilter !== 'ALL'
        ? employees.find((e) => e.id === ledgerEmployeeFilter)?.name || ledgerEmployeeFilter
        : '전체';
    downloadCSV(`근태_휴일근무_장부_${selectedEmpName}_${TODAY_STR}.csv`, headers, rows);
    showNotification(`근태·휴일근무 장부(${selectedEmpName}) CSV가 다운로드되었습니다.`);
  };

  const teamMatrixSummary = useMemo(() => {
    return SOLOMON_TEAMS.map((team) => {
      const members = employees.filter((e) => (e.teamName || '처리계') === team);
      const smCount = members.filter((m) => m.roleType === 'SM').length;
      const siCount = members.filter((m) => m.roleType === 'SI').length;
      const regularCount = members.filter((m) => m.employmentType === '정규직').length;
      return { team, total: members.length, smCount, siCount, regularCount };
    });
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const matchSearch =
        emp.id.toLowerCase().includes(empSearch.toLowerCase()) ||
        emp.name.includes(empSearch) ||
        (emp.teamName || '').includes(empSearch) ||
        emp.currentProject.toLowerCase().includes(empSearch.toLowerCase()) ||
        emp.vendorName.includes(empSearch);
      const matchTeam = empTeamFilter === 'ALL' || (emp.teamName || '처리계') === empTeamFilter;
      const matchType = empTypeFilter === 'ALL' || emp.employmentType === empTypeFilter;

      let matchStatus = empStatusFilter === 'ALL' || emp.status === empStatusFilter;
      if (empStatusFilter === 'EXPIRING_30') {
        const d = getDaysUntil(emp.contractEnd);
        matchStatus = emp.status === '투입' && d !== null && d >= 0 && d <= 30;
      } else if (empStatusFilter === 'STARTING_30') {
        const d = getDaysUntil(emp.contractStart);
        matchStatus = emp.status === '대기' && d !== null && d >= 0 && d <= 30;
      }

      return matchSearch && matchTeam && matchType && matchStatus;
    });
  }, [employees, empSearch, empTeamFilter, empTypeFilter, empStatusFilter]);

  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === '대기' || r.status === '취소요청'),
    [requests]
  );

  const adminKpis = useMemo(() => {
    const expiringSoonList = employees.filter((emp) => {
      if (emp.status !== '투입') return false;
      const d = getDaysUntil(emp.contractEnd);
      return d !== null && d >= 0 && d <= 30;
    });
    const startingSoonList = employees.filter((emp) => {
      if (emp.status !== '대기') return false;
      const d = getDaysUntil(emp.contractStart);
      return d !== null && d >= 0 && d <= 30;
    });
    return { expiringSoonList, startingSoonList };
  }, [employees]);

  const projectSummaryList = useMemo(() => {
    const grouped = {};
    employees.forEach((emp) => {
      const pName = emp.currentProject || '미배정';
      if (!grouped[pName]) {
        grouped[pName] = {
          projectName: pName,
          roleType: emp.roleType || 'SI',
          startDate: emp.contractStart,
          endDate: emp.contractEnd,
          members: [],
        };
      }
      grouped[pName].members.push(emp);
      if (
        emp.contractStart &&
        (!grouped[pName].startDate || emp.contractStart < grouped[pName].startDate)
      ) {
        grouped[pName].startDate = emp.contractStart;
      }
      if (emp.contractEnd && (!grouped[pName].endDate || emp.contractEnd > grouped[pName].endDate)) {
        grouped[pName].endDate = emp.contractEnd;
      }
    });

    return Object.values(grouped)
      .map((proj) => {
        const hasActive = proj.members.some((m) => m.status === '투입');
        const hasWaiting = proj.members.some((m) => m.status === '대기');
        const status = hasActive ? '진행중' : hasWaiting ? '대기중' : '종료';
        return { ...proj, status };
      })
      .filter((proj) => {
        const matchSearch =
          proj.projectName.toLowerCase().includes(projectSearch.toLowerCase()) ||
          proj.members.some((m) => m.name.includes(projectSearch));
        const matchStatus = projectStatusFilter === 'ALL' || proj.status === projectStatusFilter;
        const matchRole = projectRoleFilter === 'ALL' || proj.roleType === projectRoleFilter;
        return matchSearch && matchStatus && matchRole;
      });
  }, [employees, projectSearch, projectStatusFilter, projectRoleFilter]);

  const projectStatusCounts = useMemo(() => {
    return projectSummaryList.reduce((acc, p) => {
      acc[p.status] = (acc[p.status] || 0) + 1;
      return acc;
    }, {});
  }, [projectSummaryList]);

  const filteredLedger = useMemo(() => {
    return requests.filter((req) => {
      const emp = employees.find((e) => e.id === req.employeeId);
      const matchEmp = ledgerEmployeeFilter === 'ALL' || req.employeeId === ledgerEmployeeFilter;
      const q = ledgerSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        (emp?.name || '').toLowerCase().includes(q) ||
        (emp?.teamName || '').toLowerCase().includes(q) ||
        (req.subType || '').toLowerCase().includes(q) ||
        (req.reason || '').toLowerCase().includes(q) ||
        (req.startDate || '').includes(q);
      const matchCat = ledgerCategoryFilter === 'ALL' || req.category === ledgerCategoryFilter;
      const matchStatus = ledgerStatusFilter === 'ALL' || req.status === ledgerStatusFilter;
      return matchEmp && matchSearch && matchCat && matchStatus;
    });
  }, [requests, employees, ledgerEmployeeFilter, ledgerSearch, ledgerCategoryFilter, ledgerStatusFilter]);

  const weeklyReportData = useMemo(() => {
    const divisions = [
      {
        divisionKey: 'CARD',
        title: '카드지원팀',
        teams: ['처리계', '정보보안', '커머셜운영', 'JB & 푸본', 'TMC(서울역)', 'TMC(여의도)'],
        prevIssue: weeklyReportConfig.cardPrevIssue,
        currIssue: weeklyReportConfig.cardCurrIssue,
      },
      {
        divisionKey: 'EBIZ',
        title: '이비즈 / BDP',
        teams: ['이비즈', 'BDP'],
        prevIssue: weeklyReportConfig.ebizPrevIssue,
        currIssue: weeklyReportConfig.ebizCurrIssue,
      },
    ].filter(
      (d) =>
        weeklyReportConfig.selectedDivision === 'ALL' ||
        weeklyReportConfig.selectedDivision === d.divisionKey
    );

    return divisions.map((div) => {
      const divEmps = employees.filter((e) => div.teams.includes(e.teamName || '처리계'));
      const buildItems = (field, startRange, endRange) =>
        divEmps
          .filter((emp) => emp[field] && emp[field] >= startRange && emp[field] <= endRange)
          .map((emp) => ({
            id: `${emp.id}-${field}`,
            emp,
            projectName: emp.currentProject,
            startDate: emp.contractStart,
            endDate: emp.contractEnd,
          }));

      return {
        ...div,
        prevEnds: buildItems('contractEnd', weeklyReportConfig.prevStart, weeklyReportConfig.prevEnd),
        prevStarts: buildItems(
          'contractStart',
          weeklyReportConfig.prevStart,
          weeklyReportConfig.prevEnd
        ),
        currEnds: buildItems('contractEnd', weeklyReportConfig.currStart, weeklyReportConfig.currEnd),
        currStarts: buildItems(
          'contractStart',
          weeklyReportConfig.currStart,
          weeklyReportConfig.currEnd
        ),
      };
    });
  }, [employees, weeklyReportConfig]);

  const handleCopyWeeklyReport = () => {
    const lines = [];
    lines.push(
      `[주간업무보고] 전주 실적(${formatKoreanMonthDay(
        weeklyReportConfig.prevStart
      )} ~ ${formatKoreanMonthDay(weeklyReportConfig.prevEnd)}) / 금주 계획(${formatKoreanMonthDay(
        weeklyReportConfig.currStart
      )} ~ ${formatKoreanMonthDay(weeklyReportConfig.currEnd)})`
    );
    lines.push('====================================================================');

    weeklyReportData.forEach((sec) => {
      lines.push(`\n■ 사업부문: ${sec.title}`);
      lines.push(`[전주 실적]`);
      if (sec.prevIssue.trim()) lines.push(sec.prevIssue.trim());
      if (sec.prevEnds.length > 0) {
        lines.push(`○ ITO / 프로젝트 종료`);
        sec.prevEnds.forEach((c) => {
          lines.push(
            `${c.emp.name} ${c.emp.rank} - ${c.projectName} 종료 (~ ${formatKoreanYearMonthDay(
              c.endDate
            )})`
          );
        });
      }
      if (sec.prevStarts.length > 0) {
        lines.push(`○ 프로젝트 / ITO 투입`);
        sec.prevStarts.forEach((c) => {
          const mm = calculateContractMM(c.startDate, c.endDate);
          lines.push(
            `${c.emp.name} ${c.emp.rank} - ${c.projectName}(${formatKoreanYearMonthDay(
              c.startDate
            )} ~ ${mm}MM)`
          );
        });
      }

      lines.push(`\n[금주 계획]`);
      if (sec.currIssue.trim()) lines.push(sec.currIssue.trim());
      if (sec.currEnds.length > 0) {
        lines.push(`○ ITO / 프로젝트 종료 예정`);
        sec.currEnds.forEach((c) => {
          lines.push(
            `${c.emp.name} ${c.emp.rank} - ${c.projectName} 종료 (~ ${formatKoreanYearMonthDay(
              c.endDate
            )})`
          );
        });
      }
      if (sec.currStarts.length > 0) {
        lines.push(`○ 프로젝트 / ITO 투입 예정`);
        sec.currStarts.forEach((c) => {
          const mm = calculateContractMM(c.startDate, c.endDate);
          lines.push(
            `${c.emp.name} ${c.emp.rank} - ${c.projectName}(${formatKoreanYearMonthDay(
              c.startDate
            )} ~ ${mm}MM)`
          );
        });
      }
    });

    navigator.clipboard?.writeText(lines.join('\n'));
    setCopiedWeeklyReport(true);
    setTimeout(() => setCopiedWeeklyReport(false), 2500);
    showNotification('본사 주간업무보고 텍스트가 클립보드에 복사되었습니다.');
  };

  const exportWeeklyReportCSV = () => {
    const headers = [
      '사업부문',
      `전주 실적 (${formatKoreanMonthDay(weeklyReportConfig.prevStart)} ~ ${formatKoreanMonthDay(
        weeklyReportConfig.prevEnd
      )})`,
      `금주 계획 (${formatKoreanMonthDay(weeklyReportConfig.currStart)} ~ ${formatKoreanMonthDay(
        weeklyReportConfig.currEnd
      )})`,
    ];
    const rows = weeklyReportData.map((sec) => {
      const prevLines = [
        sec.prevIssue.trim(),
        ...(sec.prevEnds.length > 0
          ? [
              '○ ITO / 프로젝트 종료',
              ...sec.prevEnds.map(
                (c) =>
                  `${c.emp.name} ${c.emp.rank} - ${c.projectName} 종료 (~ ${formatKoreanYearMonthDay(
                    c.endDate
                  )})`
              ),
            ]
          : []),
        ...(sec.prevStarts.length > 0
          ? [
              '○ 프로젝트 투입',
              ...sec.prevStarts.map(
                (c) =>
                  `${c.emp.name} ${c.emp.rank} - ${c.projectName}(${formatKoreanYearMonthDay(
                    c.startDate
                  )} ~ ${calculateContractMM(c.startDate, c.endDate)}MM)`
              ),
            ]
          : []),
      ].filter(Boolean);

      const currLines = [
        sec.currIssue.trim(),
        ...(sec.currEnds.length > 0
          ? [
              '○ ITO / 프로젝트 종료 예정',
              ...sec.currEnds.map(
                (c) =>
                  `${c.emp.name} ${c.emp.rank} - ${c.projectName} 종료 (~ ${formatKoreanYearMonthDay(
                    c.endDate
                  )})`
              ),
            ]
          : []),
        ...(sec.currStarts.length > 0
          ? [
              '○ 프로젝트 투입 예정',
              ...sec.currStarts.map(
                (c) =>
                  `${c.emp.name} ${c.emp.rank} - ${c.projectName}(${formatKoreanYearMonthDay(
                    c.startDate
                  )} ~ ${calculateContractMM(c.startDate, c.endDate)}MM)`
              ),
            ]
          : []),
      ].filter(Boolean);

      return [sec.title, prevLines.join('\n'), currLines.join('\n')];
    });

    downloadCSV(`본사_주간업무보고_${weeklyReportConfig.currStart}.csv`, headers, rows);
    showNotification('본사 주간업무보고 양식(CSV)이 다운로드되었습니다.');
  };

  // ============================================================================
  // 6. 렌더링
  // ============================================================================
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-16">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-sm">
              S
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-sm text-slate-900">
                  솔로몬텍 인력·계약·근태 통합관리
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    dbConnected
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}
                >
                  {dbConnected ? '● 암호화 보안연동' : '오프라인 로컬 모드'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                기준일: {TODAY_STR} · 정규직·프리랜서·협력사 통합 관리
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {authRole === 'USER' && currentUser && (
              <>
                <span className="hidden sm:inline-block text-xs font-bold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-xl">
                  {currentUser.name} {currentUser.rank} ({currentUser.teamName || '처리계'})
                </span>
                <button
                  type="button"
                  onClick={() => setShowChangePwModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
                >
                  비밀번호 변경
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>로그아웃</span>
                </button>
              </>
            )}

            {authRole === 'ADMIN' && (
              <>
                <span className="hidden sm:inline-flex items-center gap-1 text-xs font-extrabold text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-xl border border-indigo-200">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>팀장(관리자)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowAdminPwModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 transition"
                >
                  비밀번호 변경
                </button>
                {!DEFAULT_SUPABASE_KEY && (
                  <button
                    type="button"
                    onClick={() => setShowDbModal(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-slate-200 transition"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>{dbConnected ? 'DB 연결됨' : 'DB 키 설정'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>로그아웃</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl text-xs font-bold text-white flex items-center gap-2 ${
              toast.type === 'error' ? 'bg-rose-600' : 'bg-slate-900'
            }`}
          >
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {authRole === 'NONE' && (
        <main className="max-w-md mx-auto px-4 py-12">
          <div className="bg-white rounded-3xl p-6 sm:p-7 shadow-lg border border-slate-200 space-y-5">
            <div className="text-center space-y-1">
              <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-xl mx-auto shadow-md">
                S
              </div>
              <h1 className="text-lg font-extrabold text-slate-900 pt-2">
                <span
                  onClick={() => {
                    setLoginRoleTab((prev) => (prev === 'ADMIN' ? 'USER' : 'ADMIN'));
                    setLoginError('');
                  }}
                  className="cursor-default select-none"
                >
                  솔로몬텍
                </span>{' '}
                근태 · 인력 통합 시스템
              </h1>
              <p className="text-xs text-slate-500">
                {loginRoleTab === 'ADMIN'
                  ? '관리자 비밀번호를 입력해 주세요.'
                  : '성명과 비밀번호를 입력해 로그인해 주세요.'}
              </p>
            </div>

            {loginRoleTab === 'USER' ? (
              <form onSubmit={handleUserLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">성명</label>
                  <input
                    type="text"
                    placeholder="본인 성명 입력 (예: 홍길동)"
                    value={loginForm.name}
                    onChange={(e) => setLoginForm({ ...loginForm, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    비밀번호 (초기값: 휴대폰 번호 뒷 4자리)
                  </label>
                  <input
                    type="password"
                    placeholder="비밀번호 입력"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>
                {loginError && <p className="text-xs font-bold text-rose-600">{loginError}</p>}
                <button
                  type="submit"
                  disabled={isAuthenticating}
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white font-bold text-sm shadow-md transition"
                >
                  {isAuthenticating ? '보안 인증 확인 중...' : '내 휴가 조회 · 신청 시작하기'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                  <Lock className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                  <span>
                    전체 인원·계약 대장, 휴가 승인, 본사 주간업무보고는 팀장 전용 비밀번호 서버 인증 후 접근할 수 있습니다.
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    관리자 비밀번호
                  </label>
                  <input
                    type="password"
                    placeholder="팀장 전용 비밀번호 입력"
                    value={adminPasswordInput}
                    onChange={(e) => setAdminPasswordInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>
                {loginError && <p className="text-xs font-bold text-rose-600">{loginError}</p>}
                <button
                  type="submit"
                  disabled={isAuthenticating}
                  className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-sm shadow-md transition"
                >
                  {isAuthenticating ? '관리자 서버 인증 중...' : '관리자 대시보드 로그인'}
                </button>
              </form>
            )}
          </div>
        </main>
      )}

      {authRole === 'USER' && currentUser && (
        <main className="max-w-lg mx-auto px-4 py-5 space-y-5">
          <section className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 rounded-2xl p-5 text-white shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-indigo-400/25 text-indigo-100 text-[11px] font-bold">
                    {currentUser.teamName || '처리계'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">
                    {currentUser.employmentType} · {currentUser.vendorName}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 text-[11px] font-bold">
                    {currentUser.status}
                  </span>
                </div>
                <h1 className="text-lg font-extrabold tracking-tight">
                  {currentUser.name} {currentUser.rank}
                </h1>
                <p className="text-xs text-indigo-200 mt-0.5">{currentUser.currentProject}</p>
              </div>
              <div className="text-right shrink-0">
                <span className="block text-[11px] text-indigo-200">남은 사용 가능 휴가</span>
                <span className="text-3xl font-black text-white">
                  {currentUserStats.remainingDays}
                  <span className="text-sm font-bold ml-0.5">일</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5 pt-3 mt-3 border-t border-white/15 text-center">
              <div className="bg-white/10 rounded-xl py-2 px-1">
                <span className="block text-[10px] text-indigo-200">기본 부여</span>
                <span className="text-xs font-extrabold">{currentUserStats.baseLeaveDays}일</span>
              </div>
              <div className="bg-emerald-500/20 border border-emerald-300/30 rounded-xl py-2 px-1">
                <span className="block text-[10px] text-emerald-200">휴일근무 적립</span>
                <span className="text-xs font-extrabold text-emerald-100">
                  +{currentUserStats.holidayBonusDays}일
                  {currentUserStats.adjustmentTotal !== 0 &&
                    ` (${currentUserStats.adjustmentTotal > 0 ? `+${currentUserStats.adjustmentTotal}` : currentUserStats.adjustmentTotal})`}
                </span>
              </div>
              <div className="bg-white/10 rounded-xl py-2 px-1">
                <span className="block text-[10px] text-indigo-200">사용 연차</span>
                <span className="text-xs font-extrabold">-{currentUserStats.usedLeaveDays}일</span>
              </div>
              <div className="bg-white/10 rounded-xl py-2 px-1">
                <span className="block text-[10px] text-indigo-200">경조·공가·검진</span>
                <span className="text-xs font-extrabold">
                  {currentUserStats.usedCondolenceDays +
                    currentUserStats.usedPublicDays +
                    currentUserStats.usedHealthDays}
                  일
                </span>
              </div>
            </div>

            <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-[11px] text-indigo-200">
              <span>
                산정식: 기본 {currentUserStats.baseLeaveDays}일 + 휴일근무 {currentUserStats.holidayBonusDays}일
                {currentUserStats.adjustmentTotal !== 0
                  ? ` ${currentUserStats.adjustmentTotal > 0 ? `+ 조정 ${currentUserStats.adjustmentTotal}일` : `- 조정 ${Math.abs(currentUserStats.adjustmentTotal)}일`}`
                  : ''}{' '}
                - 사용 {currentUserStats.usedLeaveDays}일
              </span>
              <span className="font-bold text-white shrink-0">
                계약종료 {currentUser.contractEnd}
              </span>
            </div>
          </section>

          <nav className="grid grid-cols-4 gap-1.5 bg-white p-1.5 rounded-2xl shadow-sm border border-slate-200">
            {[
              { id: 'LEAVE', label: '휴가신청', icon: Calendar },
              { id: 'CONDOLENCE', label: '경조·공가', icon: HeartHandshake },
              { id: 'HOLIDAY_WORK', label: '휴일근무', icon: Award },
              { id: 'HISTORY', label: '내역/취소', icon: History },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = userTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setUserTab(tab.id)}
                  className={`flex flex-col items-center justify-center py-2.5 px-1 rounded-xl text-xs font-bold transition ${
                    active ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 mb-1" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {userTab === 'LEAVE' && (
            <form
              onSubmit={handleLeaveSubmit}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900">일반 휴가 신청</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  연차(1일), 오전반차(0.5일), 오후반차(0.5일) 또는 여러 날짜를 선택해 신청할 수 있습니다.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'RANGE', label: '기간 선택 (연속일)' },
                  { id: 'MULTI', label: '개별 날짜 선택 (복수일)' },
                ].map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => setLeaveForm({ ...leaveForm, dateMode: m.id })}
                    className={`py-2 rounded-xl border text-xs font-bold transition ${
                      leaveForm.dateMode === m.id
                        ? 'bg-indigo-50 border-indigo-600 text-indigo-700'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {leaveForm.dateMode === 'RANGE' ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">휴가 유형</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: '연차 (1일)', unit: 1 },
                        { label: '오전반차 (0.5일)', unit: 0.5 },
                        { label: '오후반차 (0.5일)', unit: 0.5 },
                      ].map((opt) => (
                        <button
                          type="button"
                          key={opt.label}
                          onClick={() =>
                            setLeaveForm({ ...leaveForm, subType: opt.label, unitDays: opt.unit })
                          }
                          className={`py-2.5 px-2 rounded-xl border text-xs font-bold text-center transition ${
                            leaveForm.subType === opt.label
                              ? 'bg-indigo-50 border-indigo-600 text-indigo-700'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">시작일</label>
                      <input
                        type="date"
                        value={leaveForm.startDate}
                        onChange={(e) =>
                          setLeaveForm({
                            ...leaveForm,
                            startDate: e.target.value,
                            endDate:
                              e.target.value > leaveForm.endDate ? e.target.value : leaveForm.endDate,
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">종료일</label>
                      <input
                        type="date"
                        value={leaveForm.endDate}
                        min={leaveForm.startDate}
                        onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                        required
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={multiDateDraft.date}
                      onChange={(e) => setMultiDateDraft({ ...multiDateDraft, date: e.target.value })}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                    <select
                      value={multiDateDraft.unit}
                      onChange={(e) =>
                        setMultiDateDraft({ ...multiDateDraft, unit: Number(e.target.value) })
                      }
                      className="px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                    >
                      <option value={1}>연차(1일)</option>
                      <option value={0.5}>반차(0.5일)</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddMultiDate}
                      className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                    >
                      추가
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {leaveForm.multiDates.map((item) => (
                      <div
                        key={item.date}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                      >
                        <span className="font-bold text-slate-800">
                          {item.date} ({item.unit}일)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setLeaveForm({
                              ...leaveForm,
                              multiDates: leaveForm.multiDates.filter((d) => d.date !== item.date),
                            })
                          }
                          className="text-rose-600 font-bold"
                        >
                          삭제
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-3.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">차감 예정 휴가 일수 (주말 제외)</span>
                <span className="text-base font-black text-indigo-700">{computedLeaveDays}일</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">사유 (선택)</label>
                <input
                  type="text"
                  placeholder="예: 개인 연차 사용"
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md transition"
              >
                휴가 신청하기 ({computedLeaveDays}일)
              </button>
            </form>
          )}

          {userTab === 'CONDOLENCE' && (
            <form
              onSubmit={handleCondolenceSubmit}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900">경조휴가 · 공가 · 건강검진 신청</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  경조·공가(민방위/예비군)·건강검진은 개인 잔여 연차에서 차감되지 않고 별도 일수로만 집계됩니다.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">신청 항목 선택</label>
                <select
                  value={condolenceForm.ruleId}
                  onChange={(e) => {
                    const nextRule =
                      SPECIAL_LEAVE_RULES.find((r) => r.id === e.target.value) ||
                      SPECIAL_LEAVE_RULES[0];
                    setCondolenceForm({
                      ...condolenceForm,
                      ruleId: e.target.value,
                      customDays: nextRule.days,
                    });
                  }}
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-300 text-sm font-semibold bg-slate-50"
                >
                  <optgroup label="── 공가 · 건강검진 (연차 미차감 별도 집계) ──">
                    {SPECIAL_LEAVE_RULES.filter((r) => r.group !== 'CONDOLENCE').map((rule) => (
                      <option key={rule.id} value={rule.id}>
                        {rule.reason} — 1일 또는 0.5일 선택
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="── 경조휴가 (주말 제외 자동 계산 · 연차 미차감) ──">
                    {SPECIAL_LEAVE_RULES.filter((r) => r.group === 'CONDOLENCE').map((rule) => (
                      <option key={rule.id} value={rule.id}>
                        {rule.reason} — {rule.days}일 부여
                      </option>
                    ))}
                  </optgroup>
                </select>
                <p className="text-[11px] text-indigo-600 mt-1.5 font-medium">
                  ※ {selectedCondolenceRule.note}
                </p>
              </div>

              {selectedCondolenceRule.allowHalf && (
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">
                    사용 일수 선택 (종일 / 반일)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: '종일 (1일)', val: 1 },
                      { label: '반일 (0.5일)', val: 0.5 },
                    ].map((opt) => (
                      <button
                        type="button"
                        key={opt.val}
                        onClick={() => setCondolenceForm({ ...condolenceForm, customDays: opt.val })}
                        className={`py-2.5 rounded-xl border text-xs font-bold transition ${
                          effectiveSpecialDays === opt.val
                            ? 'bg-indigo-50 border-indigo-600 text-indigo-700 ring-1 ring-indigo-600'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">신청 시작일자</label>
                <input
                  type="date"
                  value={condolenceForm.startDate}
                  onChange={(e) =>
                    setCondolenceForm({ ...condolenceForm, startDate: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                  required
                />
              </div>

              <div className="bg-indigo-50/80 border border-indigo-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">집계 구분 및 일수</span>
                  <span className="text-base font-extrabold text-indigo-700">
                    {selectedCondolenceRule.group === 'PUBLIC'
                      ? '공가'
                      : selectedCondolenceRule.group === 'HEALTH'
                      ? '건강검진'
                      : '경조휴가'}{' '}
                    · {effectiveSpecialDays}일
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">적용 기간 (주말 제외)</span>
                  <span className="font-bold text-slate-900">
                    {condolenceForm.startDate === computedCondolenceEndDate
                      ? condolenceForm.startDate
                      : `${condolenceForm.startDate} ~ ${computedCondolenceEndDate}`}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-700 font-semibold pt-1 border-t border-indigo-200/60">
                  ✓ 개인 잔여 연차({currentUserStats.remainingDays}일)에서 차감되지 않고 별도 항목으로만 집계됩니다.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">상세 메모 (선택)</label>
                <input
                  type="text"
                  placeholder="예: 민방위 훈련 소집, 병원 검진, 경조 상세 내용 등"
                  value={condolenceForm.reason}
                  onChange={(e) => setCondolenceForm({ ...condolenceForm, reason: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md transition"
              >
                {selectedCondolenceRule.reason} 신청하기 ({effectiveSpecialDays}일 · 연차 미차감)
              </button>
            </form>
          )}

          {userTab === 'HOLIDAY_WORK' && (
            <form
              onSubmit={handleHolidayWorkSubmit}
              className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900">휴일근무 등록 및 휴가 가산</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  팀장 승인 시 근무 인정 일수만큼 잔여 휴가가 자동으로 가산(+)됩니다.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">근무 일자</label>
                  <input
                    type="date"
                    value={hwForm.workDate}
                    onChange={(e) => setHwForm({ ...hwForm, workDate: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">인정 휴가 일수</label>
                  <select
                    value={hwForm.days}
                    onChange={(e) => setHwForm({ ...hwForm, days: Number(e.target.value) })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold"
                  >
                    <option value={1}>1일 가산 (+1.0일)</option>
                    <option value={0.5}>반일 가산 (+0.5일)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">시작 시각</label>
                  <input
                    type="time"
                    value={hwForm.startTime}
                    onChange={(e) => setHwForm({ ...hwForm, startTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">종료 시각</label>
                  <input
                    type="time"
                    value={hwForm.endTime}
                    onChange={(e) => setHwForm({ ...hwForm, endTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">수행 업무 사유</label>
                <input
                  type="text"
                  placeholder="예: 운영 배포 지원, 장애 대응 등"
                  value={hwForm.reason}
                  onChange={(e) => setHwForm({ ...hwForm, reason: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">근무 증빙 첨부 (선택)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleProofFileChange}
                  className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition"
              >
                휴일근무 승인 요청 (+{hwForm.days}일)
              </button>
            </form>
          )}

          {userTab === 'HISTORY' && (
            <section className="space-y-4">
              <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">나의 근태 · 휴가 신청 및 취소 내역</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    결재 대기 건은 즉시 취소 가능하며, 과거 일자 포함 이미 승인된 건도 취소 요청을 올릴 수 있습니다.
                  </p>
                </div>

                <div className="divide-y divide-slate-100">
                  {requests.filter((r) => r.employeeId === currentUser.id).length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      등록된 근태 · 휴가 신청 이력이 없습니다.
                    </p>
                  ) : (
                    requests
                      .filter((r) => r.employeeId === currentUser.id)
                      .map((req) => {
                        const canCancel = req.status === '대기' || req.status === '승인';
                        return (
                          <div key={req.id} className="py-3 flex items-start justify-between gap-2">
                            <div className="space-y-1 flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                                    req.category === 'HOLIDAY_WORK'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : req.category === 'CONDOLENCE'
                                      ? 'bg-purple-100 text-purple-800'
                                      : req.category === 'PUBLIC' || req.category === 'HEALTH'
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-indigo-100 text-indigo-800'
                                  }`}
                                >
                                  {req.subType}
                                </span>
                                <span className="text-[11px] text-slate-500 font-medium">
                                  {req.startDate === req.endDate
                                    ? req.startDate
                                    : `${req.startDate} ~ ${req.endDate}`}{' '}
                                  ({req.days}일)
                                </span>
                                {req.startDate < TODAY_STR && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-bold">
                                    과거일자
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-600 break-words">{req.reason}</p>
                            </div>

                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                  req.status === '승인'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : req.status === '대기'
                                    ? 'bg-amber-100 text-amber-800'
                                    : req.status === '취소요청'
                                    ? 'bg-orange-100 text-orange-800'
                                    : req.status === '취소'
                                    ? 'bg-slate-200 text-slate-600'
                                    : 'bg-rose-100 text-rose-800'
                                }`}
                              >
                                {req.status}
                              </span>

                              {canCancel && (
                                <button
                                  type="button"
                                  onClick={() => openCancelRequestModal(req)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold transition"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>{req.status === '대기' ? '신청취소' : '취소요청'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            </section>
          )}
        </main>
      )}

      {authRole === 'ADMIN' && (
        <main className="max-w-7xl mx-auto px-4 py-6 space-y-5">
          {isLoadingDb && (
            <div className="bg-white rounded-2xl p-4 border border-slate-200 text-center text-xs font-bold text-slate-600">
              암호화된 데이터베이스에서 대장 정보를 불러오는 중입니다...
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setEmpStatusFilter('ALL');
                  setAdminTab('EMPLOYEES');
                }}
                className="text-left bg-white hover:bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200 shadow-sm transition"
              >
                <span className="text-[11px] text-slate-500 block">전체 관리 인원</span>
                <span className="text-base font-black text-slate-900">{employees.length}명</span>
              </button>
              <button
                type="button"
                onClick={() => setAdminTab('APPROVALS')}
                className="text-left bg-white hover:bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200 shadow-sm transition"
              >
                <span className="text-[11px] text-slate-500 block">결재·취소 대기 건수</span>
                <span className="text-base font-black text-amber-600">{pendingRequests.length}건</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmpStatusFilter((prev) =>
                    prev === 'EXPIRING_30' ? 'ALL' : 'EXPIRING_30'
                  );
                  setAdminTab('EMPLOYEES');
                }}
                className={`text-left px-4 py-2.5 rounded-2xl border shadow-sm transition ${
                  empStatusFilter === 'EXPIRING_30'
                    ? 'bg-rose-600 border-rose-600 text-white ring-2 ring-rose-300'
                    : 'bg-white hover:bg-rose-50/60 border-slate-200'
                }`}
              >
                <span
                  className={`text-[11px] block ${
                    empStatusFilter === 'EXPIRING_30' ? 'text-rose-100' : 'text-slate-500'
                  }`}
                >
                  30일 내 만료 임박 {empStatusFilter === 'EXPIRING_30' ? '(필터중)' : '(클릭 조회)'}
                </span>
                <span
                  className={`text-base font-black ${
                    empStatusFilter === 'EXPIRING_30' ? 'text-white' : 'text-rose-600'
                  }`}
                >
                  {adminKpis.expiringSoonList.length}명
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmpStatusFilter((prev) =>
                    prev === 'STARTING_30' ? 'ALL' : 'STARTING_30'
                  );
                  setAdminTab('EMPLOYEES');
                }}
                className={`text-left px-4 py-2.5 rounded-2xl border shadow-sm transition ${
                  empStatusFilter === 'STARTING_30'
                    ? 'bg-amber-600 border-amber-600 text-white ring-2 ring-amber-300'
                    : 'bg-white hover:bg-amber-50/60 border-slate-200'
                }`}
              >
                <span
                  className={`text-[11px] block ${
                    empStatusFilter === 'STARTING_30' ? 'text-amber-100' : 'text-slate-500'
                  }`}
                >
                  30일 내 투입 예정 {empStatusFilter === 'STARTING_30' ? '(필터중)' : '(클릭 조회)'}
                </span>
                <span
                  className={`text-base font-black ${
                    empStatusFilter === 'STARTING_30' ? 'text-white' : 'text-amber-600'
                  }`}
                >
                  {adminKpis.startingSoonList.length}명
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(employees.length > 0 || requests.length > 0 || leaveAdjustments.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setResetMode('LEAVE_ONLY');
                    setShowResetDbConfirm(true);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition"
                >
                  테이블별 데이터 초기화
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowBulkUploadModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition"
              >
                <Upload className="w-4 h-4" />
                <span>인원 일괄 업로드</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewEmpModal(true)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm transition"
              >
                <UserPlus className="w-4 h-4" />
                <span>신규 인원 등록</span>
              </button>
            </div>
          </div>

          <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
            <div className="flex items-center gap-1.5 min-w-max">
              <button
                onClick={() => setAdminTab('APPROVALS')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                  adminTab === 'APPROVALS'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>결재 대기함 ({pendingRequests.length})</span>
              </button>

              <button
                onClick={() => setAdminTab('EMPLOYEES')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                  adminTab === 'EMPLOYEES'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>인원·계약 대장 ({employees.length})</span>
              </button>

              <button
                onClick={() => setAdminTab('PROJECTS')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                  adminTab === 'PROJECTS'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Briefcase className="w-4 h-4" />
                <span>프로젝트 현황</span>
              </button>

              <button
                onClick={() => setAdminTab('LEDGER')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                  adminTab === 'LEDGER'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>전체 근태·휴일근무 장부</span>
              </button>

              <button
                onClick={() => setAdminTab('WEEKLY_REPORT')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
                  adminTab === 'WEEKLY_REPORT'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <ClipboardList className="w-4 h-4" />
                <span>본사 주간업무보고</span>
              </button>
            </div>
          </div>

          {adminTab === 'APPROVALS' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  결재 · 취소 요청 대기 목록 ({pendingRequests.length}건)
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNaverWorksModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                >
                  ⚡ 네이버웍스 결재메일 무인 자동연동 설정
                </button>
              </div>

              {pendingRequests.length === 0 ? (
                <div className="bg-white rounded-2xl p-10 text-center border border-slate-200 text-slate-500 text-sm">
                  현재 처리 대기 중인 휴가·경조·공가·휴일근무 또는 취소 요청 건이 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pendingRequests.map((req) => {
                    const emp = employees.find((e) => e.id === req.employeeId);
                    const st = emp ? employeeStatsMap[emp.id] : null;
                    const isCancelReq = req.status === '취소요청';
                    const isHw = req.category === 'HOLIDAY_WORK';
                    const isCondolence = req.category === 'CONDOLENCE';
                    const isPublicOrHealth =
                      req.category === 'PUBLIC' || req.category === 'HEALTH';

                    return (
                      <div
                        key={req.id}
                        className={`bg-white rounded-2xl p-5 shadow-sm border flex flex-col justify-between space-y-4 ${
                          isCancelReq ? 'border-orange-300 ring-1 ring-orange-200' : 'border-slate-200'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                {isCancelReq ? (
                                  <span className="px-2.5 py-1 rounded-lg text-xs font-extrabold bg-orange-100 text-orange-800">
                                    🔄 취소요청 (원상복구)
                                  </span>
                                ) : (
                                  <span
                                    className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                                      isHw
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : isCondolence
                                        ? 'bg-purple-100 text-purple-800'
                                        : isPublicOrHealth
                                        ? 'bg-sky-100 text-sky-800'
                                        : 'bg-indigo-100 text-indigo-800'
                                    }`}
                                  >
                                    {isHw
                                      ? '휴일근무 (+가산)'
                                      : isCondolence
                                      ? '경조휴가 (미차감)'
                                      : isPublicOrHealth
                                      ? '공가·검진 (미차감)'
                                      : '휴가 사용 (-차감)'}
                                  </span>
                                )}
                                <span className="text-xs font-bold text-slate-500">{req.subType}</span>
                              </div>
                              <h3 className="text-base font-extrabold text-slate-900 mt-2">
                                {emp?.name} {emp?.rank}{' '}
                                <span className="text-xs font-medium text-slate-500">
                                  ({emp?.teamName || '처리계'} · {emp?.employmentType} ·{' '}
                                  {emp?.vendorName})
                                </span>
                              </h3>
                            </div>

                            {st && (
                              <div className="text-right bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
                                <span className="block text-[10px] text-slate-500">현재 잔여</span>
                                <span className="text-sm font-black text-indigo-700">
                                  {st.remainingDays}일
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1.5 border border-slate-100">
                            <div className="flex justify-between">
                              <span className="text-slate-500">대상 일자 / 일수</span>
                              <span className="font-bold text-slate-900">
                                {req.startDate === req.endDate
                                  ? req.startDate
                                  : `${req.startDate} ~ ${req.endDate}`}{' '}
                                ({isHw ? `+${req.days}일` : `${req.days}일`})
                              </span>
                            </div>
                            {req.workTime && (
                              <div className="flex justify-between">
                                <span className="text-slate-500">근무 시간</span>
                                <span className="font-bold text-slate-900">{req.workTime}</span>
                              </div>
                            )}
                            <div className="pt-1 border-t border-slate-200/70">
                              <span className="text-slate-500 block mb-0.5">사유 / 취소 사유</span>
                              <p className="text-slate-800 font-medium">{req.reason}</p>
                            </div>
                          </div>

                          {isHw && req.proofImage && (
                            <div className="space-y-1.5">
                              <span className="block text-[11px] font-bold text-slate-500">
                                첨부 증빙 (클릭 시 확대)
                              </span>
                              <button
                                type="button"
                                onClick={() => setPreviewImage(req.proofImage)}
                                className="group relative w-full h-28 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 block"
                              >
                                <img
                                  src={req.proofImage}
                                  alt="휴일근무 증빙"
                                  className="w-full h-full object-cover group-hover:scale-105 transition"
                                />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleRequestDecision(req.id, '반려')}
                            className="py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold transition"
                          >
                            {isCancelReq ? '취소 반려 (승인유지)' : '반려 처리'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDecision(req.id, '승인')}
                            className={`py-2.5 rounded-xl text-white text-xs font-extrabold shadow-sm transition ${
                              isCancelReq
                                ? 'bg-orange-600 hover:bg-orange-700'
                                : 'bg-indigo-600 hover:bg-indigo-700'
                            }`}
                          >
                            {isCancelReq
                              ? req.category === 'LEAVE'
                                ? `취소 승인 (+${req.days}일 복구)`
                                : req.category === 'HOLIDAY_WORK'
                                ? `취소 승인 (-${req.days}일 회수)`
                                : '취소 승인 (원상복구)'
                              : isHw
                              ? `승인 (+${req.days}일 가산)`
                              : isCondolence || isPublicOrHealth
                              ? '승인 (별도 집계)'
                              : `승인 (-${req.days}일 차감)`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {adminTab === 'EMPLOYEES' && (
            <section className="space-y-4">
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800">
                    업무파트별 인원 현황 (클릭 시 해당 파트 필터)
                  </span>
                  {empTeamFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setEmpTeamFilter('ALL')}
                      className="text-[11px] font-bold text-indigo-600 hover:underline"
                    >
                      전체 파트 보기
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                  {teamMatrixSummary.map((item) => {
                    const active = empTeamFilter === item.team;
                    return (
                      <button
                        key={item.team}
                        type="button"
                        onClick={() => setEmpTeamFilter(active ? 'ALL' : item.team)}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                        }`}
                      >
                        <span className="block text-[11px] font-extrabold truncate">{item.team}</span>
                        <span className="text-base font-black block mt-0.5">{item.total}명</span>
                        <span
                          className={`block text-[10px] mt-0.5 ${
                            active ? 'text-indigo-100' : 'text-slate-500'
                          }`}
                        >
                          SM {item.smCount} · SI {item.siCount} (정규 {item.regularCount})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-slate-900">
                    인원 · 계약 및 휴가 정산 통합 대장
                  </h2>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="사번, 성명, 파트, 프로젝트 검색..."
                        value={empSearch}
                        onChange={(e) => setEmpSearch(e.target.value)}
                        className="pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs w-48 sm:w-56"
                      />
                    </div>

                    <select
                      value={empTeamFilter}
                      onChange={(e) => setEmpTeamFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                    >
                      <option value="ALL">전체 업무파트</option>
                      {SOLOMON_TEAMS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>

                    <select
                      value={empTypeFilter}
                      onChange={(e) => setEmpTypeFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                    >
                      <option value="ALL">전체 채용형태</option>
                      <option value="정규직">정규직</option>
                      <option value="계약직(개인)">계약직(개인)</option>
                      <option value="프리랜서">프리랜서</option>
                      <option value="협력사">협력사</option>
                    </select>

                    <select
                      value={empStatusFilter}
                      onChange={(e) => setEmpStatusFilter(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                    >
                      <option value="ALL">전체 투입상태</option>
                      <option value="EXPIRING_30">
                        🔥 30일 내 만료 임박 ({adminKpis.expiringSoonList.length}명)
                      </option>
                      <option value="STARTING_30">
                        🚀 30일 내 투입 예정 ({adminKpis.startingSoonList.length}명)
                      </option>
                      <option value="투입">투입</option>
                      <option value="대기">대기</option>
                      <option value="종료">종료</option>
                    </select>

                    <button
                      type="button"
                      onClick={exportEmployeesCSV}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>엑셀(CSV) 추출</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                        <th className="py-3 px-3.5">업무파트 / 사번 / 성명</th>
                        <th className="py-3 px-3.5">채용형태 · 소속</th>
                        <th className="py-3 px-3.5">현재 투입 프로젝트</th>
                        <th className="py-3 px-3.5">상태 · 계약기간</th>
                        <th className="py-3 px-3.5 text-center">휴가 정산 (기본/가산/조정/사용)</th>
                        <th className="py-3 px-3.5 text-center">경조·공가·검진</th>
                        <th className="py-3 px-3.5 text-center">잔여 휴가</th>
                        <th className="py-3 px-3.5 text-center">비밀번호</th>
                        <th className="py-3 px-3.5 text-right">계약 · 정보 관리</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredEmployees.map((emp) => {
                        const st = employeeStatsMap[emp.id];
                        const daysToEnd = getDaysUntil(emp.contractEnd);
                        const daysToStart = getDaysUntil(emp.contractStart);
                        const isExpiringSoon =
                          emp.status === '투입' &&
                          daysToEnd !== null &&
                          daysToEnd >= 0 &&
                          daysToEnd <= 30;
                        const isStartingSoon =
                          emp.status === '대기' &&
                          daysToStart !== null &&
                          daysToStart >= 0 &&
                          daysToStart <= 30;
                        const specialSum =
                          (st.usedCondolenceDays || 0) +
                          (st.usedPublicDays || 0) +
                          (st.usedHealthDays || 0);

                        return (
                          <tr key={emp.id} className="hover:bg-slate-50/80 transition">
                            <td className="py-3.5 px-3.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                                  {emp.teamName || '처리계'}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-bold">
                                  {emp.id}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openEmployeeDetailModal(emp.id)}
                                  className="font-extrabold text-slate-900 hover:text-indigo-600 underline decoration-slate-300"
                                >
                                  {emp.name} {emp.rank}
                                </button>
                              </div>
                              <span className="block text-[11px] text-slate-400 mt-0.5">
                                {emp.phone || `뒷자리 ${emp.phoneLast4}`}
                              </span>
                            </td>

                            <td className="py-3.5 px-3.5">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold">
                                {emp.employmentType}
                              </span>
                              <span className="block text-[11px] text-slate-500 mt-1">
                                {emp.vendorName} ({emp.roleType})
                              </span>
                            </td>

                            <td className="py-3.5 px-3.5 max-w-xs">
                              <p
                                className="font-semibold text-slate-800 truncate"
                                title={emp.currentProject}
                              >
                                {emp.currentProject}
                              </p>
                            </td>

                            <td className="py-3.5 px-3.5">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full font-extrabold text-[11px] ${
                                    emp.status === '투입'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : emp.status === '대기'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-200 text-slate-700'
                                  }`}
                                >
                                  {emp.status}
                                </span>
                                {isExpiringSoon && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-extrabold text-[10px]">
                                    만료 D-{daysToEnd}
                                  </span>
                                )}
                                {isStartingSoon && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-extrabold text-[10px]">
                                    투입 D-{daysToStart}
                                  </span>
                                )}
                              </div>
                              <span className="block text-[11px] text-slate-500 mt-1">
                                {emp.contractStart} ~ {emp.contractEnd}
                              </span>
                            </td>

                            <td className="py-3.5 px-3.5 text-center">
                              <div className="inline-flex items-center gap-1 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
                                <span className="text-slate-600">{st.baseLeaveDays}</span>
                                <span className="text-slate-300">/</span>
                                <span className="text-emerald-700 font-bold">
                                  +{st.holidayBonusDays}
                                </span>
                                <span className="text-slate-300">/</span>
                                <span
                                  className={`font-bold ${
                                    st.adjustmentTotal > 0
                                      ? 'text-indigo-700'
                                      : st.adjustmentTotal < 0
                                      ? 'text-rose-700'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {st.adjustmentTotal >= 0
                                    ? `+${st.adjustmentTotal}`
                                    : st.adjustmentTotal}
                                </span>
                                <span className="text-slate-300">/</span>
                                <span className="text-slate-700 font-semibold">
                                  -{st.usedLeaveDays}
                                </span>
                              </div>
                            </td>

                            <td className="py-3.5 px-3.5 text-center">
                              <span className="font-bold text-slate-700">{specialSum}일</span>
                              <span className="block text-[10px] text-slate-400">
                                경{st.usedCondolenceDays}/공{st.usedPublicDays}/검{st.usedHealthDays}
                              </span>
                            </td>

                            <td className="py-3.5 px-3.5 text-center">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-xl font-black text-sm ${
                                  st.remainingDays <= 2
                                    ? 'bg-rose-50 text-rose-700'
                                    : 'bg-indigo-50 text-indigo-700'
                                }`}
                              >
                                {st.remainingDays}일
                              </span>
                            </td>

                            <td className="py-3.5 px-3.5 text-center">
                              <button
                                type="button"
                                onClick={() => setResetPwTargetEmp(emp)}
                                className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] border border-rose-200 transition"
                              >
                                초기화
                              </button>
                            </td>

                            <td className="py-3.5 px-3.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openContractActionModal(emp, 'EXTEND')}
                                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold transition"
                                >
                                  연장/재투입
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openContractActionModal(emp, 'EDIT')}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition"
                                >
                                  프로젝트수정
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEmployeeDetailModal(emp.id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold transition"
                                >
                                  상세·이력조회
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {adminTab === 'PROJECTS' && (
            <section className="space-y-4">
              <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900">
                  프로젝트별 투입 현황 ({projectSummaryList.length}건)
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="프로젝트명, 투입인력 검색..."
                      value={projectSearch}
                      onChange={(e) => setProjectSearch(e.target.value)}
                      className="pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs w-48 sm:w-56"
                    />
                  </div>

                  <select
                    value={projectStatusFilter}
                    onChange={(e) => setProjectStatusFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="ALL">전체 진행상태</option>
                    <option value="진행중">진행중 ({projectStatusCounts['진행중'] || 0})</option>
                    <option value="대기중">대기중 ({projectStatusCounts['대기중'] || 0})</option>
                    <option value="종료">종료 ({projectStatusCounts['종료'] || 0})</option>
                  </select>

                  <select
                    value={projectRoleFilter}
                    onChange={(e) => setProjectRoleFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="ALL">전체 구분 (SI/SM)</option>
                    <option value="SI">SI</option>
                    <option value="SM">SM</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {projectSummaryList.map((proj) => (
                  <div
                    key={proj.projectName}
                    className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                              proj.status === '진행중'
                                ? 'bg-emerald-100 text-emerald-800'
                                : proj.status === '대기중'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {proj.status}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-extrabold">
                            {proj.roleType}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {proj.startDate} ~ {proj.endDate}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-900">{proj.projectName}</h3>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-slate-900 text-white text-xs font-extrabold shrink-0">
                        총 {proj.members.length}명
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                      {proj.members.map((m) => (
                        <div key={m.id} className="py-2 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-slate-900">
                              {m.name} {m.rank}
                            </span>{' '}
                            <span className="text-slate-500">
                              ({m.teamName || '처리계'} · {m.employmentType})
                            </span>
                            <span className="block text-[11px] text-slate-400">
                              {m.contractStart} ~ {m.contractEnd}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              m.status === '투입'
                                ? 'bg-emerald-50 text-emerald-700'
                                : m.status === '대기'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {adminTab === 'LEDGER' && (
            <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    전체 및 개별 인력 근태 · 휴가 · 휴일근무 통합 장부 ({filteredLedger.length}건)
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    특정 직원을 선택하거나 성명을 검색하면 해당 인력의 모든 휴가·근태 요청 내역과 합계를 조회할 수 있습니다.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={ledgerEmployeeFilter}
                    onChange={(e) => setLedgerEmployeeFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-indigo-300 bg-indigo-50/60 text-indigo-900 text-xs font-extrabold"
                  >
                    <option value="ALL">👤 전체 인원 ({employees.length}명)</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} {emp.rank} ({emp.teamName || '처리계'})
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="성명, 일자, 사유 검색..."
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      className="pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs w-40 sm:w-48"
                    />
                  </div>

                  <select
                    value={ledgerCategoryFilter}
                    onChange={(e) => setLedgerCategoryFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="ALL">전체 구분</option>
                    <option value="LEAVE">일반 휴가 (-차감)</option>
                    <option value="HOLIDAY_WORK">휴일 근무 (+가산)</option>
                    <option value="CONDOLENCE">경조 휴가 (미차감)</option>
                    <option value="PUBLIC">공가 (미차감)</option>
                    <option value="HEALTH">건강검진 (미차감)</option>
                  </select>

                  <select
                    value={ledgerStatusFilter}
                    onChange={(e) => setLedgerStatusFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="ALL">전체 상태</option>
                    <option value="승인">승인</option>
                    <option value="대기">대기</option>
                    <option value="취소요청">취소요청</option>
                    <option value="취소">취소</option>
                    <option value="반려">반려</option>
                  </select>

                  <button
                    type="button"
                    onClick={exportLedgerCSV}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>장부 CSV</span>
                  </button>
                </div>
              </div>

              {ledgerEmployeeFilter !== 'ALL' &&
                (() => {
                  const selEmp = employees.find((e) => e.id === ledgerEmployeeFilter);
                  const st = selEmp ? employeeStatsMap[selEmp.id] : null;
                  if (!selEmp || !st) return null;
                  return (
                    <div className="px-4 py-3 bg-indigo-50/70 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-indigo-950">
                          [{selEmp.teamName || '처리계'}] {selEmp.name} {selEmp.rank} ({selEmp.id})
                        </span>
                        <span className="text-slate-600">
                          기본 {st.baseLeaveDays}일 · 휴일가산 +{st.holidayBonusDays}일 · 팀장조정{' '}
                          {st.adjustmentTotal >= 0 ? `+${st.adjustmentTotal}` : st.adjustmentTotal}일 ·{' '}
                          <strong>사용연차 {st.usedLeaveDays}일</strong> ·{' '}
                          <strong className="text-indigo-700">잔여 {st.remainingDays}일</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEmployeeDetailModal(selEmp.id)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-bold hover:bg-indigo-100"
                      >
                        개인 상세창 열기
                      </button>
                    </div>
                  );
                })()}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                      <th className="py-3 px-4">신청일시</th>
                      <th className="py-3 px-4">업무파트 / 성명</th>
                      <th className="py-3 px-4">구분 / 세부유형</th>
                      <th className="py-3 px-4">대상 일자</th>
                      <th className="py-3 px-4 text-center">일수</th>
                      <th className="py-3 px-4">사유 및 근무시간</th>
                      <th className="py-3 px-4 text-center">증빙</th>
                      <th className="py-3 px-4 text-center">승인상태</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredLedger.map((req) => {
                      const emp = employees.find((e) => e.id === req.employeeId);
                      const isHw = req.category === 'HOLIDAY_WORK';
                      const isCondolence = req.category === 'CONDOLENCE';
                      const isPublicOrHealth =
                        req.category === 'PUBLIC' || req.category === 'HEALTH';

                      return (
                        <tr key={req.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 text-slate-500">{req.createdAt}</td>
                          <td className="py-3 px-4 font-bold text-slate-900">
                            <span className="text-[11px] text-indigo-600 mr-1.5">
                              [{emp?.teamName || '처리계'}]
                            </span>
                            <button
                              type="button"
                              onClick={() => emp && openEmployeeDetailModal(emp.id)}
                              className="hover:text-indigo-600 underline decoration-slate-300"
                            >
                              {emp?.name} {emp?.rank}
                            </button>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                isHw
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : isCondolence
                                  ? 'bg-purple-100 text-purple-800'
                                  : isPublicOrHealth
                                  ? 'bg-sky-100 text-sky-800'
                                  : 'bg-indigo-100 text-indigo-800'
                              }`}
                            >
                              {req.subType}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-700 font-medium">
                            {req.startDate === req.endDate
                              ? req.startDate
                              : `${req.startDate} ~ ${req.endDate}`}
                          </td>
                          <td className="py-3 px-4 text-center font-extrabold">
                            {isHw ? (
                              <span className="text-emerald-700">+{req.days}일</span>
                            ) : isCondolence || isPublicOrHealth ? (
                              <span className="text-sky-700">{req.days}일 (미차감)</span>
                            ) : (
                              <span className="text-indigo-700">-{req.days}일</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-700 max-w-xs">
                            <p className="truncate" title={req.reason}>
                              {req.reason}
                            </p>
                            {req.workTime && (
                              <span className="text-[11px] text-slate-400 block">
                                근무시간: {req.workTime}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            {req.proofImage ? (
                              <button
                                type="button"
                                onClick={() => setPreviewImage(req.proofImage)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>보기</span>
                              </button>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                                req.status === '승인'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : req.status === '대기'
                                  ? 'bg-amber-100 text-amber-800'
                                  : req.status === '취소요청'
                                  ? 'bg-orange-100 text-orange-800'
                                  : req.status === '취소'
                                  ? 'bg-slate-200 text-slate-600'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {req.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {adminTab === 'WEEKLY_REPORT' && (
            <section className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    본사 주간업무보고 자동 추출 (전주 실적 / 금주 계획)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    인원·계약 대장의 투입일·종료일을 기준으로 본사 보고 양식 문구를 자동 생성합니다.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={weeklyReportConfig.selectedDivision}
                    onChange={(e) =>
                      setWeeklyReportConfig({
                        ...weeklyReportConfig,
                        selectedDivision: e.target.value,
                      })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                  >
                    <option value="ALL">전체 사업부문</option>
                    <option value="CARD">카드지원팀</option>
                    <option value="EBIZ">이비즈 / BDP</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleCopyWeeklyReport}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition"
                  >
                    {copiedWeeklyReport ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>{copiedWeeklyReport ? '복사 완료!' : '주간보고 텍스트 복사'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={exportWeeklyReportCSV}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>양식 엑셀(CSV) 추출</span>
                  </button>
                </div>
              </div>

              <div className="p-4 border-b border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/70 text-xs">
                <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 space-y-1.5">
                  <span className="font-extrabold text-sky-900 block">
                    ① 전주 실적 기간 ({formatKoreanMonthDay(weeklyReportConfig.prevStart)} ~{' '}
                    {formatKoreanMonthDay(weeklyReportConfig.prevEnd)})
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={weeklyReportConfig.prevStart}
                      onChange={(e) =>
                        setWeeklyReportConfig({ ...weeklyReportConfig, prevStart: e.target.value })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white font-semibold"
                    />
                    <span>~</span>
                    <input
                      type="date"
                      value={weeklyReportConfig.prevEnd}
                      onChange={(e) =>
                        setWeeklyReportConfig({ ...weeklyReportConfig, prevEnd: e.target.value })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white font-semibold"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1.5">
                  <span className="font-extrabold text-indigo-900 block">
                    ② 금주 계획 기간 ({formatKoreanMonthDay(weeklyReportConfig.currStart)} ~{' '}
                    {formatKoreanMonthDay(weeklyReportConfig.currEnd)})
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={weeklyReportConfig.currStart}
                      onChange={(e) =>
                        setWeeklyReportConfig({ ...weeklyReportConfig, currStart: e.target.value })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-white font-semibold"
                    />
                    <span>~</span>
                    <input
                      type="date"
                      value={weeklyReportConfig.currEnd}
                      onChange={(e) =>
                        setWeeklyReportConfig({ ...weeklyReportConfig, currEnd: e.target.value })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-white font-semibold"
                    />
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto p-4">
                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-sky-500 text-white font-extrabold text-center">
                      <th className="border border-slate-400 py-2.5 px-3 w-36">사업부문</th>
                      <th className="border border-slate-400 py-2.5 px-4 w-1/2">
                        전주 실적 ( {formatKoreanMonthDay(weeklyReportConfig.prevStart)} ~{' '}
                        {formatKoreanMonthDay(weeklyReportConfig.prevEnd)} )
                      </th>
                      <th className="border border-slate-400 py-2.5 px-4 w-1/2">
                        금주 계획 ( {formatKoreanMonthDay(weeklyReportConfig.currStart)} ~{' '}
                        {formatKoreanMonthDay(weeklyReportConfig.currEnd)} )
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeklyReportData.map((sec) => {
                      const isCard = sec.divisionKey === 'CARD';
                      return (
                        <tr key={sec.divisionKey} className="align-top">
                          <td className="border border-slate-400 bg-amber-50/80 font-extrabold text-center py-6 px-3 text-slate-900">
                            {sec.title}
                          </td>

                          <td className="border border-slate-400 p-3.5 space-y-3 bg-white">
                            <div>
                              <span className="block text-[11px] font-extrabold text-blue-700 mb-1">
                                [주요업무 및 이슈 메모 - 직접 수정 가능]
                              </span>
                              <textarea
                                rows={3}
                                value={sec.prevIssue}
                                onChange={(e) =>
                                  setWeeklyReportConfig({
                                    ...weeklyReportConfig,
                                    ...(isCard
                                      ? { cardPrevIssue: e.target.value }
                                      : { ebizPrevIssue: e.target.value }),
                                  })
                                }
                                className="w-full p-2 rounded-lg border border-slate-200 text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              />
                            </div>

                            <div className="space-y-1">
                              <span className="font-extrabold text-slate-800 block">
                                ○ ITO / 프로젝트 종료
                              </span>
                              {sec.prevEnds.length === 0 ? (
                                <p className="text-slate-400 pl-2">- 해당 기간 종료 인원 없음</p>
                              ) : (
                                sec.prevEnds.map((c) => (
                                  <p key={c.id} className="text-slate-800 pl-2 font-medium">
                                    {c.emp.name} {c.emp.rank} - {c.projectName} 종료 (~{' '}
                                    {formatKoreanYearMonthDay(c.endDate)})
                                  </p>
                                ))
                              )}
                            </div>

                            <div className="space-y-1">
                              <span className="font-extrabold text-slate-800 block">
                                ○ 프로젝트 / ITO 투입
                              </span>
                              {sec.prevStarts.length === 0 ? (
                                <p className="text-slate-400 pl-2">- 해당 기간 신규 투입 인원 없음</p>
                              ) : (
                                sec.prevStarts.map((c) => {
                                  const mm = calculateContractMM(c.startDate, c.endDate);
                                  return (
                                    <p key={c.id} className="text-slate-800 pl-2 font-medium">
                                      {c.emp.name} {c.emp.rank} - {c.projectName}(
                                      {formatKoreanYearMonthDay(c.startDate)} ~ {mm}MM)
                                    </p>
                                  );
                                })
                              )}
                            </div>
                          </td>

                          <td className="border border-slate-400 p-3.5 space-y-3 bg-white">
                            <div>
                              <span className="block text-[11px] font-extrabold text-blue-700 mb-1">
                                [주요업무 및 계획 메모 - 직접 수정 가능]
                              </span>
                              <textarea
                                rows={3}
                                value={sec.currIssue}
                                onChange={(e) =>
                                  setWeeklyReportConfig({
                                    ...weeklyReportConfig,
                                    ...(isCard
                                      ? { cardCurrIssue: e.target.value }
                                      : { ebizCurrIssue: e.target.value }),
                                  })
                                }
                                className="w-full p-2 rounded-lg border border-slate-200 text-xs leading-relaxed focus:outline-none focus:ring-1 focus:ring-indigo-500"
                              />
                            </div>

                            <div className="space-y-1">
                              <span className="font-extrabold text-slate-800 block">
                                ○ ITO / 프로젝트 종료 예정
                              </span>
                              {sec.currEnds.length === 0 ? (
                                <p className="text-slate-400 pl-2">- 해당 기간 종료 예정 인원 없음</p>
                              ) : (
                                sec.currEnds.map((c) => (
                                  <p key={c.id} className="text-slate-800 pl-2 font-medium">
                                    {c.emp.name} {c.emp.rank} - {c.projectName} 종료 (~{' '}
                                    {formatKoreanYearMonthDay(c.endDate)})
                                  </p>
                                ))
                              )}
                            </div>

                            <div className="space-y-1">
                              <span className="font-extrabold text-slate-800 block">
                                ○ 프로젝트 / ITO 투입 예정
                              </span>
                              {sec.currStarts.length === 0 ? (
                                <p className="text-slate-400 pl-2">- 해당 기간 투입 예정 인원 없음</p>
                              ) : (
                                sec.currStarts.map((c) => {
                                  const mm = calculateContractMM(c.startDate, c.endDate);
                                  return (
                                    <p key={c.id} className="text-slate-800 pl-2 font-medium">
                                      {c.emp.name} {c.emp.rank} - {c.projectName}(
                                      {formatKoreanYearMonthDay(c.startDate)} ~ {mm}MM)
                                    </p>
                                  );
                                })
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      )}

      {/* 휴가 / 근태 신청 취소 확인 모달 */}
      {cancelTargetReq && (
        <div
          onClick={() => setCancelTargetReq(null)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                {cancelTargetReq.status === '대기' ? '휴가·근태 신청 즉시 취소' : '승인 건 취소 요청'}
              </h3>
              <button
                type="button"
                onClick={() => setCancelTargetReq(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
              <p className="font-extrabold text-slate-900">
                {cancelTargetReq.subType} ({cancelTargetReq.days}일)
              </p>
              <p className="text-slate-600">
                대상 일자:{' '}
                <strong>
                  {cancelTargetReq.startDate === cancelTargetReq.endDate
                    ? cancelTargetReq.startDate
                    : `${cancelTargetReq.startDate} ~ ${cancelTargetReq.endDate}`}
                </strong>
                {cancelTargetReq.startDate < TODAY_STR && (
                  <span className="ml-1.5 text-rose-600 font-bold">(과거 일자)</span>
                )}
              </p>
              <p className="text-[11px] text-slate-500 pt-1">
                {cancelTargetReq.status === '대기'
                  ? '결재 대기 중인 건이므로 즉시 취소 처리됩니다.'
                  : '이미 승인된 건(과거 일자 포함)은 팀장 승인 즉시 차감/가산 일수가 자동 원상 복구됩니다.'}
              </p>
            </div>

            <form onSubmit={handleConfirmCancelRequest} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">
                  취소 사유 {cancelTargetReq.status === '승인' ? '*' : '(선택)'}
                </label>
                <input
                  type="text"
                  placeholder="예: 일정 변경, 프로젝트 지원으로 인한 미사용 등"
                  value={cancelReasonInput}
                  onChange={(e) => setCancelReasonInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required={cancelTargetReq.status === '승인'}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCancelTargetReq(null)}
                  className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold"
                >
                  닫기
                </button>
                <button
                  type="submit"
                  className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold"
                >
                  {cancelTargetReq.status === '대기' ? '즉시 취소하기' : '취소 요청 접수'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 인원·계약 대장 엑셀(CSV) 일괄 업로드 & 성명 기준 자동 수정 모달 */}
      {showBulkUploadModal && (
        <div
          onClick={() => setShowBulkUploadModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-4xl w-full p-6 space-y-4 shadow-2xl my-8 max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  개인정보 · 계약 · 휴가 대장 일괄 등록 및 수정 (엑셀/CSV)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  <strong>성명(고유 이름) 기준</strong>으로 자동 매칭됩니다. 프로젝트 변경으로 <strong>사번이 바뀌었더라도 기존 인원으로 자동 업데이트되며 기존 휴가·근태 이력과 비밀번호가 새 사번으로 자동 이관</strong>됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkUploadModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="font-extrabold text-slate-800 block">
                  1단계: 현재 인원 명단 내려받아 수정하거나 CSV 파일 선택
                </span>
                <p className="text-[11px] text-slate-600">
                  열 순서:{' '}
                  <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono">
                    업무파트 | 사번 | 성명* | 직급 | 휴대폰번호* | 채용형태 | 소속사 | 투입구분(SI/SM) | 현재프로젝트 | 투입일 | 종료일 | 기본부여휴가
                  </code>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {employees.length > 0 && (
                  <button
                    type="button"
                    onClick={downloadCurrentEmployeesForBulkEditCSV}
                    className="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm transition"
                  >
                    📤 현재 인원 전체 내려받기 ({employees.length}명)
                  </button>
                )}
                <button
                  type="button"
                  onClick={downloadBulkTemplateCSV}
                  className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold transition"
                >
                  📥 빈 표준 양식(CSV)
                </button>
                <label className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer transition">
                  📂 CSV 파일 선택
                  <input
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleBulkFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-indigo-50/50 p-3 rounded-xl border border-indigo-100">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-700">업무파트 미입력 시 기본값:</span>
                <select
                  value={bulkDefaultTeam}
                  onChange={(e) => setBulkDefaultTeam(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                >
                  {SOLOMON_TEAMS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-700">종료일 미입력 시 기본값:</span>
                <input
                  type="date"
                  value={bulkDefaultEndDate}
                  onChange={(e) => setBulkDefaultEndDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-extrabold text-slate-800">
                  2단계: 엑셀에서 수정/추가한 영역 복사(Ctrl+C) 후 붙여넣기(Ctrl+V) 또는 CSV 확인
                </label>
                {bulkRawText && (
                  <button
                    type="button"
                    onClick={() => setBulkRawText('')}
                    className="text-rose-600 font-bold hover:underline"
                  >
                    입력창 비우기
                  </button>
                )}
              </div>
              <textarea
                rows={5}
                value={bulkRawText}
                onChange={(e) => setBulkRawText(e.target.value)}
                placeholder={`예시 (성명이 같으면 사번이 바뀌어도 기존수정 + 이력 자동이관, 새로운 성명은 신규등록):\n처리계, Q99881, 홍길동, 과장, 010-1234-5678, 정규직, 솔로몬텍, SM, 현대카드_신규프로젝트, 2026-07-01, 2026-12-31, 15`}
                className="w-full p-3 rounded-xl border border-slate-300 font-mono text-[11px] focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {parsedBulkPreview.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-extrabold text-slate-800">
                    3단계: 업로드 데이터 미리보기 (전체 {parsedBulkPreview.length}행 →{' '}
                    <span className="text-emerald-700">신규등록 {bulkNewCount}명</span> ·{' '}
                    <span className="text-indigo-700">기존수정 {bulkUpdateCount}명</span> ·{' '}
                    <span className="text-rose-600">
                      오류 {parsedBulkPreview.length - validBulkRows.length}건
                    </span>
                    )
                  </span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-60">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0">
                      <tr>
                        <th className="py-2 px-2.5">처리구분</th>
                        <th className="py-2 px-2.5">업무파트</th>
                        <th className="py-2 px-2.5">사번</th>
                        <th className="py-2 px-2.5">성명/직급</th>
                        <th className="py-2 px-2.5">휴대폰</th>
                        <th className="py-2 px-2.5">채용/소속</th>
                        <th className="py-2 px-2.5">구분</th>
                        <th className="py-2 px-2.5">프로젝트</th>
                        <th className="py-2 px-2.5">계약기간</th>
                        <th className="py-2 px-2.5">기본휴가</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedBulkPreview.map((row) => (
                        <tr
                          key={row.rowNum}
                          className={
                            !row.valid
                              ? 'bg-rose-50 text-rose-800'
                              : row.isUpdate
                              ? 'bg-indigo-50/40'
                              : 'bg-white'
                          }
                        >
                          <td className="py-2 px-2.5 font-bold whitespace-nowrap">
                            {!row.valid ? (
                              <span className="text-rose-600">✕ {row.errorMsg}</span>
                            ) : row.isUpdate ? (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                                {row.idChanged
                                  ? `🔄 기존수정 (사번변경 ${row.oldId}→${row.emp.id})`
                                  : '🔄 기존수정'}
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                🆕 신규등록
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2.5">{row.emp.teamName}</td>
                          <td className="py-2 px-2.5 font-mono">{row.emp.id}</td>
                          <td className="py-2 px-2.5 font-bold">
                            {row.emp.name} {row.emp.rank}
                          </td>
                          <td className="py-2 px-2.5">{row.emp.phone}</td>
                          <td className="py-2 px-2.5">
                            {row.emp.employmentType} ({row.emp.vendorName})
                          </td>
                          <td className="py-2 px-2.5">{row.emp.roleType}</td>
                          <td className="py-2 px-2.5 max-w-[160px] truncate">
                            {row.emp.currentProject}
                          </td>
                          <td className="py-2 px-2.5 whitespace-nowrap">
                            {row.emp.contractStart} ~ {row.emp.contractEnd}
                          </td>
                          <td className="py-2 px-2.5 font-bold">{row.emp.baseLeaveDays}일</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowBulkUploadModal(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold"
              >
                취소
              </button>
              <button
                type="button"
                disabled={validBulkRows.length === 0 || isBulkSaving}
                onClick={handleConfirmBulkUpload}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold shadow-sm transition"
              >
                {isBulkSaving
                  ? '암호화 및 DB 일괄 반영 중...'
                  : `신규 ${bulkNewCount}명 + 수정 ${bulkUpdateCount}명 일괄 반영 실행`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 신규 인원 등록 모달 */}
      {showNewEmpModal && (
        <div
          onClick={() => setShowNewEmpModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">신규 인원 및 투입 등록</h3>
              <button
                type="button"
                onClick={() => setShowNewEmpModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEmployee} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    사번 (미입력 시 자동채번)
                  </label>
                  <input
                    type="text"
                    placeholder="예: Q12371"
                    value={newEmpForm.employeeCode}
                    onChange={(e) => setNewEmpForm({ ...newEmpForm, employeeCode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">업무파트 / 팀 *</label>
                  <select
                    value={newEmpForm.teamName}
                    onChange={(e) => setNewEmpForm({ ...newEmpForm, teamName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-slate-50"
                  >
                    {SOLOMON_TEAMS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">성명 (고유 이름) *</label>
                  <input
                    type="text"
                    placeholder="예: 홍길동"
                    value={newEmpForm.name}
                    onChange={(e) => setNewEmpForm({ ...newEmpForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">직급</label>
                  <select
                    value={newEmpForm.rank}
                    onChange={(e) => setNewEmpForm({ ...newEmpForm, rank: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  >
                    {['사원', '대리', '과장', '차장', '부장', '책임', '팀장'].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">휴대폰 번호 *</label>
                  <input
                    type="text"
                    placeholder="010-1234-5678"
                    value={newEmpForm.phone}
                    onChange={(e) =>
                      setNewEmpForm({ ...newEmpForm, phone: formatPhoneNumberInput(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">채용형태</label>
                  <select
                    value={newEmpForm.employmentType}
                    onChange={(e) =>
                      setNewEmpForm({ ...newEmpForm, employmentType: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  >
                    <option value="정규직">정규직</option>
                    <option value="계약직(개인)">계약직(개인)</option>
                    <option value="프리랜서">프리랜서</option>
                    <option value="협력사">협력사</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">소속사</label>
                  <input
                    type="text"
                    placeholder="예: 솔로몬텍 / 협력사명"
                    value={newEmpForm.vendorName}
                    onChange={(e) => setNewEmpForm({ ...newEmpForm, vendorName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">투입 구분</label>
                  <select
                    value={newEmpForm.roleType}
                    onChange={(e) => setNewEmpForm({ ...newEmpForm, roleType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  >
                    <option value="SI">SI</option>
                    <option value="SM">SM</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 mb-1">투입 프로젝트명 *</label>
                <input
                  type="text"
                  placeholder="예: 현대카드_26년도 PLCC Express 연간 통합계약"
                  value={newEmpForm.currentProject}
                  onChange={(e) => setNewEmpForm({ ...newEmpForm, currentProject: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">투입 시작일 *</label>
                  <input
                    type="date"
                    value={newEmpForm.contractStart}
                    onChange={(e) => setNewEmpForm({ ...newEmpForm, contractStart: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">계약 종료일 *</label>
                  <input
                    type="date"
                    value={newEmpForm.contractEnd}
                    onChange={(e) => setNewEmpForm({ ...newEmpForm, contractEnd: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">기본 부여 휴가(일)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={newEmpForm.baseLeaveDays}
                    onChange={(e) => setNewEmpForm({ ...newEmpForm, baseLeaveDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewEmpModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                >
                  인원 등록 저장
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 계약 연장 / 재투입 / 프로젝트 수정 모달 */}
      {contractModal && (
        <div
          onClick={() => setContractModal(null)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">
                {contractModal.emp.name} {contractModal.emp.rank} ({contractModal.emp.id})
              </h3>
              <button
                type="button"
                onClick={() => setContractModal(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveContractAction} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">프로젝트명</label>
                <input
                  type="text"
                  value={contractForm.projectName}
                  onChange={(e) =>
                    setContractForm({ ...contractForm, projectName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">구분</label>
                  <select
                    value={contractForm.roleType}
                    onChange={(e) => setContractForm({ ...contractForm, roleType: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                  >
                    <option value="SI">SI</option>
                    <option value="SM">SM</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">투입 시작일</label>
                  <input
                    type="date"
                    value={contractForm.startDate}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, startDate: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">계약 종료일</label>
                  <input
                    type="date"
                    value={contractForm.endDate}
                    onChange={(e) => setContractForm({ ...contractForm, endDate: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                    required
                  />
                </div>
              </div>

              {contractModal.mode === 'EXTEND' ? (
                <div>
                  <label className="block font-bold text-slate-600 mb-1">
                    연장 시 추가 부여 휴가(일)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={contractForm.additionalLeaveDays}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, additionalLeaveDays: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-slate-600 mb-1">기본 부여 휴가(일)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={contractForm.baseLeaveDays}
                    onChange={(e) =>
                      setContractForm({ ...contractForm, baseLeaveDays: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-600 mb-1">이력 메모</label>
                <input
                  type="text"
                  value={contractForm.note}
                  onChange={(e) => setContractForm({ ...contractForm, note: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setContractModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                >
                  저장 반영
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 개인 상세 이력, 전체 정보 수정 및 팀장 휴가 조정 모달 */}
      {detailEmpId &&
        (() => {
          const targetEmp = employees.find((e) => e.id === detailEmpId);
          if (!targetEmp) return null;
          const st = employeeStatsMap[targetEmp.id];
          const empContracts = contractHistory.filter((c) => c.employeeId === targetEmp.id);
          const empAdjustments = leaveAdjustments.filter((a) => a.employeeId === targetEmp.id);
          const empRequests = requests.filter((r) => r.employeeId === targetEmp.id);

          return (
            <div
              onClick={() => setDetailEmpId(null)}
              className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl my-8 max-h-[90vh] overflow-y-auto"
              >
                <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-bold">
                        {targetEmp.teamName || '처리계'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[11px] font-bold text-slate-700">
                        {targetEmp.id}
                      </span>
                      {targetEmp.phone && (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                          {targetEmp.phone}
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-extrabold text-slate-900 mt-1">
                      {targetEmp.name} {targetEmp.rank}{' '}
                      <span className="text-xs font-medium text-slate-500">
                        ({targetEmp.employmentType} · {targetEmp.vendorName})
                      </span>
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(!isEditingProfile)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold border border-indigo-200"
                    >
                      {isEditingProfile ? '수정 닫기' : '✎ 전체 정보 수정'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailEmpId(null)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {isEditingProfile && (
                  <form
                    onSubmit={handleSaveEmployeeProfile}
                    className="bg-indigo-50/60 border border-indigo-200 rounded-2xl p-4 space-y-3 text-xs"
                  >
                    <span className="font-extrabold text-indigo-900 block">
                      인적사항 · 프로젝트 · 계약 · 기본휴가 전체 수정 (사번 변경 시 모든 이력 자동 이관)
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">사번 *</label>
                        <input
                          type="text"
                          value={profileEditForm.id}
                          onChange={(e) =>
                            setProfileEditForm({ ...profileEditForm, id: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono"
                          required
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">업무파트 / 팀 *</label>
                        <select
                          value={profileEditForm.teamName}
                          onChange={(e) =>
                            setProfileEditForm({ ...profileEditForm, teamName: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                        >
                          {SOLOMON_TEAMS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">성명 *</label>
                        <input
                          type="text"
                          value={profileEditForm.name}
                          onChange={(e) =>
                            setProfileEditForm({ ...profileEditForm, name: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          required
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">직급</label>
                        <select
                          value={profileEditForm.rank}
                          onChange={(e) =>
                            setProfileEditForm({ ...profileEditForm, rank: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        >
                          {['사원', '대리', '과장', '차장', '부장', '책임', '팀장'].map(
                            (r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">휴대폰 번호 *</label>
                        <input
                          type="text"
                          value={profileEditForm.phone}
                          onChange={(e) =>
                            setProfileEditForm({
                              ...profileEditForm,
                              phone: formatPhoneNumberInput(e.target.value),
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          required
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">채용형태</label>
                        <select
                          value={profileEditForm.employmentType}
                          onChange={(e) =>
                            setProfileEditForm({
                              ...profileEditForm,
                              employmentType: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="정규직">정규직</option>
                          <option value="계약직(개인)">계약직(개인)</option>
                          <option value="프리랜서">프리랜서</option>
                          <option value="협력사">협력사</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">소속사</label>
                        <input
                          type="text"
                          value={profileEditForm.vendorName}
                          onChange={(e) =>
                            setProfileEditForm({ ...profileEditForm, vendorName: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">투입 구분</label>
                        <select
                          value={profileEditForm.roleType}
                          onChange={(e) =>
                            setProfileEditForm({ ...profileEditForm, roleType: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        >
                          <option value="SI">SI</option>
                          <option value="SM">SM</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">투입 프로젝트명 *</label>
                      <input
                        type="text"
                        value={profileEditForm.currentProject}
                        onChange={(e) =>
                          setProfileEditForm({ ...profileEditForm, currentProject: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">투입 시작일 *</label>
                        <input
                          type="date"
                          value={profileEditForm.contractStart}
                          onChange={(e) =>
                            setProfileEditForm({
                              ...profileEditForm,
                              contractStart: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          required
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">계약 종료일 *</label>
                        <input
                          type="date"
                          value={profileEditForm.contractEnd}
                          onChange={(e) =>
                            setProfileEditForm({ ...profileEditForm, contractEnd: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                          required
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-600 mb-1">
                          기본 부여 휴가(일)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          value={profileEditForm.baseLeaveDays}
                          onChange={(e) =>
                            setProfileEditForm({
                              ...profileEditForm,
                              baseLeaveDays: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsEditingProfile(false)}
                        className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold"
                      >
                        취소
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                      >
                        전체 정보 저장
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-5 gap-2 text-center text-xs">
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <span className="block text-[10px] text-slate-500">기본부여</span>
                    <span className="font-extrabold text-slate-800">{st.baseLeaveDays}일</span>
                  </div>
                  <div className="bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                    <span className="block text-[10px] text-emerald-700">휴일가산</span>
                    <span className="font-extrabold text-emerald-800">+{st.holidayBonusDays}일</span>
                  </div>
                  <div className="bg-indigo-50 p-2.5 rounded-xl border border-indigo-200">
                    <span className="block text-[10px] text-indigo-700">팀장조정</span>
                    <span className="font-extrabold text-indigo-800">
                      {st.adjustmentTotal >= 0
                        ? `+${st.adjustmentTotal}일`
                        : `${st.adjustmentTotal}일`}
                    </span>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <span className="block text-[10px] text-slate-500">사용연차</span>
                    <span className="font-extrabold text-slate-800">{st.usedLeaveDays}일</span>
                  </div>
                  <div className="bg-indigo-600 p-2.5 rounded-xl text-white">
                    <span className="block text-[10px] text-indigo-200">잔여휴가</span>
                    <span className="font-black text-sm">{st.remainingDays}일</span>
                  </div>
                </div>

                {/* 개인 휴가·경조·공가·휴일근무 전체 신청 내역 */}
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-800">
                      개인 휴가 · 근태 · 휴일근무 전체 신청 내역 ({empRequests.length}건)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setLedgerEmployeeFilter(targetEmp.id);
                        setDetailEmpId(null);
                        setAdminTab('LEDGER');
                      }}
                      className="text-[11px] font-bold text-indigo-600 hover:underline"
                    >
                      전체 장부에서 크게 보기 →
                    </button>
                  </div>
                  {empRequests.length === 0 ? (
                    <div className="p-4 text-center rounded-xl border border-slate-200 bg-slate-50 text-slate-400">
                      등록된 휴가 · 근태 신청 내역이 없습니다.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                      {empRequests.map((req) => {
                        const isHw = req.category === 'HOLIDAY_WORK';
                        const isSpecial =
                          req.category === 'CONDOLENCE' ||
                          req.category === 'PUBLIC' ||
                          req.category === 'HEALTH';
                        return (
                          <div
                            key={req.id}
                            className="p-3 bg-white flex items-start justify-between gap-2"
                          >
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                    isHw
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : isSpecial
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-indigo-100 text-indigo-800'
                                  }`}
                                >
                                  {req.subType}
                                </span>
                                <span className="font-bold text-slate-800">
                                  {req.startDate === req.endDate
                                    ? req.startDate
                                    : `${req.startDate} ~ ${req.endDate}`}{' '}
                                  ({isHw ? `+${req.days}일` : `${req.days}일`})
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate" title={req.reason}>
                                {req.reason}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                                req.status === '승인'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : req.status === '대기'
                                  ? 'bg-amber-100 text-amber-800'
                                  : req.status === '취소요청'
                                  ? 'bg-orange-100 text-orange-800'
                                  : req.status === '취소'
                                  ? 'bg-slate-200 text-slate-600'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {req.status}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <form
                  onSubmit={handleLeaveAdjustmentSubmit}
                  className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2.5 text-xs"
                >
                  <span className="font-extrabold text-slate-800 block">
                    팀장 권한 휴가 임의 지급(+) / 차감(-)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={leaveAdjustForm.actionType}
                      onChange={(e) =>
                        setLeaveAdjustForm({ ...leaveAdjustForm, actionType: e.target.value })
                      }
                      className="px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      <option value="ADD">지급 (+)</option>
                      <option value="SUB">차감 (-)</option>
                    </select>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      value={leaveAdjustForm.days}
                      onChange={(e) =>
                        setLeaveAdjustForm({ ...leaveAdjustForm, days: e.target.value })
                      }
                      className="w-20 px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-bold"
                      required
                    />
                    <input
                      type="text"
                      placeholder="조정 사유 (예: 특별 포상, 이월 연차 반영 등)"
                      value={leaveAdjustForm.reason}
                      onChange={(e) =>
                        setLeaveAdjustForm({ ...leaveAdjustForm, reason: e.target.value })
                      }
                      className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      required
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
                    >
                      반영
                    </button>
                  </div>

                  {empAdjustments.length > 0 && (
                    <div className="pt-2 space-y-1">
                      {empAdjustments.map((adj) => (
                        <div
                          key={adj.id}
                          className="flex items-center justify-between text-[11px] text-slate-600"
                        >
                          <span>
                            • {adj.reason} ({adj.createdAt})
                          </span>
                          <span
                            className={`font-bold ${
                              adj.delta >= 0 ? 'text-indigo-600' : 'text-rose-600'
                            }`}
                          >
                            {adj.delta >= 0 ? `+${adj.delta}일` : `${adj.delta}일`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </form>

                <div className="space-y-2 text-xs">
                  <span className="font-extrabold text-slate-800 block">프로젝트 계약 · 투입 이력</span>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {empContracts.map((cnt) => (
                      <div key={cnt.id} className="p-3 bg-white flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-900">{cnt.projectName}</span>
                          <span className="block text-[11px] text-slate-500">
                            {cnt.startDate} ~ {cnt.endDate} · {cnt.note}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
                          {cnt.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* 사용자 비밀번호 변경 모달 */}
      {showChangePwModal && (
        <div
          onClick={() => setShowChangePwModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-sm text-slate-900">비밀번호 변경</span>
              <button
                type="button"
                onClick={() => setShowChangePwModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">현재 비밀번호</label>
                <input
                  type="password"
                  value={changePwForm.currentPw}
                  onChange={(e) => setChangePwForm({ ...changePwForm, currentPw: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">새 비밀번호 (4자리 이상)</label>
                <input
                  type="password"
                  value={changePwForm.newPw}
                  onChange={(e) => setChangePwForm({ ...changePwForm, newPw: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">새 비밀번호 확인</label>
                <input
                  type="password"
                  value={changePwForm.confirmPw}
                  onChange={(e) => setChangePwForm({ ...changePwForm, confirmPw: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-bold"
              >
                암호화 변경 저장
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 팀장(관리자) 비밀번호 변경 모달 */}
      {showAdminPwModal && (
        <div
          onClick={() => setShowAdminPwModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-sm text-slate-900">
                팀장(관리자) 비밀번호 변경
              </span>
              <button
                type="button"
                onClick={() => setShowAdminPwModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangeAdminPassword} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">현재 관리자 비밀번호</label>
                <input
                  type="password"
                  value={adminPwChangeForm.currentPw}
                  onChange={(e) =>
                    setAdminPwChangeForm({ ...adminPwChangeForm, currentPw: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">새 비밀번호 (4자리 이상)</label>
                <input
                  type="password"
                  value={adminPwChangeForm.newPw}
                  onChange={(e) =>
                    setAdminPwChangeForm({ ...adminPwChangeForm, newPw: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">새 비밀번호 확인</label>
                <input
                  type="password"
                  value={adminPwChangeForm.confirmPw}
                  onChange={(e) =>
                    setAdminPwChangeForm({ ...adminPwChangeForm, confirmPw: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
              >
                관리자 비밀번호 저장
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 직원 비밀번호 초기화 확인 모달 */}
      {resetPwTargetEmp && (
        <div
          onClick={() => setResetPwTargetEmp(null)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">비밀번호 초기화 확인</h3>
              <button
                type="button"
                onClick={() => setResetPwTargetEmp(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>
                {resetPwTargetEmp.name} {resetPwTargetEmp.rank}
              </strong>
              님의 비밀번호를 초기값(휴대폰 뒷자리 <strong>{resetPwTargetEmp.phoneLast4}</strong>)으로
              암호화 초기화하시겠습니까?
            </p>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetPwTargetEmp(null)}
                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                취소
              </button>
              <button
                type="button"
                onClick={confirmResetEmployeePassword}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                초기화 실행
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 테이블별 데이터 선택 초기화 모달 */}
      {showResetDbConfirm && (
        <div
          onClick={() => setShowResetDbConfirm(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">테이블별 데이터 초기화</h3>
              <button
                type="button"
                onClick={() => setShowResetDbConfirm(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label
                onClick={() => setResetMode('LEAVE_ONLY')}
                className={`block p-3.5 rounded-xl border cursor-pointer transition ${
                  resetMode === 'LEAVE_ONLY'
                    ? 'bg-indigo-50 border-indigo-600 ring-1 ring-indigo-600'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-indigo-950">
                    ① 근태 · 휴가 · 조정 내역만 초기화 (추천)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                    개인정보 안전보존
                  </span>
                </div>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  <strong>인원 명단({employees.length}명)과 계약 이력은 그대로 유지</strong>하고, 휴가·경조·공가·휴일근무 신청({requests.length}건) 및 팀장 휴가 조정({leaveAdjustments.length}건)만 0건으로 초기화합니다.
                </p>
              </label>

              <label
                onClick={() => setResetMode('ALL')}
                className={`block p-3.5 rounded-xl border cursor-pointer transition ${
                  resetMode === 'ALL'
                    ? 'bg-rose-50 border-rose-600 ring-1 ring-rose-600'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-rose-800">
                    ② 전체 테이블 완전 초기화 (인원 명단 포함)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                    주의
                  </span>
                </div>
                <p className="text-slate-600 mt-1 leading-relaxed">
                  등록된 <strong>모든 인원 기본정보({employees.length}명)·계약 이력·근태 내역</strong>을 전부 삭제하여 처음 상태(0명)로 되돌립니다.
                </p>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowResetDbConfirm(false)}
                className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleResetSelectedData}
                className={`py-2.5 rounded-xl text-white text-xs font-bold ${
                  resetMode === 'LEAVE_ONLY'
                    ? 'bg-indigo-600 hover:bg-indigo-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {resetMode === 'LEAVE_ONLY' ? '근태·휴가 내역만 초기화' : '전체 테이블 완전 삭제'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 첨부 증빙 이미지 원본 확대 모달 */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-800">
                휴일근무 증빙 원본 미리보기
              </span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={previewImage}
              alt="증빙 확대"
              className="w-full max-h-[75vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}

      {/* 네이버웍스 결재 메일 무인 자동연동 설정 모달 */}
      {showNaverWorksModal && (
        <div
          onClick={() => setShowNaverWorksModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl my-8 max-h-[90vh] overflow-y-auto text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[11px] font-bold">
                  AUTO-SYNC
                </span>
                <h3 className="text-base font-extrabold text-slate-900 mt-1">
                  네이버웍스 결재 메일 → Supabase 무인 자동 연동
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNaverWorksModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5 text-slate-700 leading-relaxed">
              <p className="font-extrabold text-slate-900">
                1회 설정 후 100% 자동 동작 순서 (서버 비용 0원):
              </p>
              <p>
                <strong>① 네이버웍스 메일함 설정:</strong> 환경설정 → 메일 자동전달/필터에서 보낸사람{' '}
                <code>네이버웍스 결재</code> + 제목에 <code>부재 일정</code> 포함 시 팀장님
                Gmail(또는 전용 Gmail)로 자동 전달 설정
              </p>
              <p>
                <strong>② Google Apps Script 연결:</strong>{' '}
                <a
                  href="https://script.google.com"
                  target="_blank"
                  rel="noreferrer"
                  className="text-indigo-600 font-bold underline"
                >
                  script.google.com
                </a>{' '}
                에 접속해 아래 스크립트를 붙여넣고 트리거(1~5분 주기)만 켜두면, 정직원이 네이버웍스에서
                결재를 올리는 즉시 우리 DB에 자동 등록됩니다.
              </p>
            </div>

            <form
              onSubmit={handleSimulateNaverWorksWebhook}
              className="bg-indigo-50/70 p-3.5 rounded-xl border border-indigo-200 space-y-2"
            >
              <span className="font-extrabold text-indigo-900 block">
                실시간 자동 파싱 테스트 (실제 네이버웍스 메일 제목 입력 후 실행)
              </span>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={nwSampleSubject}
                  onChange={(e) => setNwSampleSubject(e.target.value)}
                  className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border border-indigo-300 bg-white font-medium"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                >
                  자동수신 실행
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                ※ 현재 인원 대장에 있는 성명(예: <code>신태호</code>, <code>이을복</code>,{' '}
                <code>김희영</code> 등)으로 테스트해 보세요.
              </p>
            </form>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-800">
                  Google Apps Script 자동 연동 코드 (현재 연결된 Supabase 키 자동 포함)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(naverWorksAppsScriptCode);
                    setCopiedNwScript(true);
                    setTimeout(() => setCopiedNwScript(false), 2500);
                    showNotification('자동 연동 스크립트 코드가 복사되었습니다.');
                  }}
                  className="px-3 py-1 rounded-lg bg-slate-900 text-white font-bold"
                >
                  {copiedNwScript ? '✓ 복사 완료' : '코드 전체 복사'}
                </button>
              </div>
              <pre className="p-3 rounded-xl bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto max-h-56">
                {naverWorksAppsScriptCode}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}