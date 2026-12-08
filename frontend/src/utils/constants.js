export const SEVERITIES = ['Critical', 'High', 'Medium', 'Low']
export const STATUSES = ['New', 'Under Review', 'Verified', 'Resolved', 'Dismissed']
export const TYPES = ['Restricted Entry', 'PPE Violation', 'Unauthorized Access', 'Fire / Smoke', 'Others']
export const TYPE_COLORS = {
  'Restricted Entry': '#1D4ED8', 'PPE Violation': '#2563EB', 'Unauthorized Access': '#60A5FA',
  'Fire / Smoke': '#38BDF8', Others: '#94A3B8',
}
export const SEV_STYLE = {
  Critical: 'bg-red-100 text-red-700 border-red-200',
  High: 'bg-orange-100 text-orange-700 border-orange-200',
  Medium: 'bg-amber-100 text-amber-700 border-amber-200',
  Low: 'bg-sky-100 text-sky-700 border-sky-200',
}
export const STATUS_STYLE = {
  New: 'bg-blue-50 text-blue-700 border-blue-200',
  'Under Review': 'bg-amber-50 text-amber-700 border-amber-200',
  Verified: 'bg-green-50 text-green-700 border-green-200',
  Resolved: 'bg-slate-100 text-slate-700 border-slate-200',
  Dismissed: 'bg-slate-50 text-slate-500 border-slate-200',
}

export const ROLES = ['Super Admin', 'Security Admin', 'Security Operator', 'Viewer']
export const PERMISSIONS = [
  'View dashboard', 'View live cameras', 'Run video analysis', 'Update incident status', 'Manage zones', 'Generate reports', 'Manage users', 'Change system settings',
]
export const ZONE_TYPES = ['Public Zone', 'Restricted Zone', 'High-Security Zone']
export const ZONE_STATUSES = ['Normal', 'Attention', 'Alert']
// ids match the category ids the backend analyzer understands
export const detectionCategories = {
  campus: [
    { id: 'zone', name: 'Restricted Zone Monitoring', desc: 'Flags people whose feet are inside the restricted area.', auto: true },
    { id: 'person', name: 'Person Detection', desc: 'Counts people in the camera view.', auto: true },
    { id: 'access', name: 'Unauthorized Access', desc: 'No automatic detector. Report these manually.', auto: false },
    { id: 'fire', name: 'Fire / Smoke Detection', desc: 'Needs a fire model (FIRE_MODEL_PATH) on the server.', auto: false },
  ],
  industry: [
    { id: 'helmet', name: 'Helmet Detection', desc: 'Needs a PPE model (PPE_MODEL_PATH) on the server.', auto: false },
    { id: 'vest', name: 'Safety Vest Detection', desc: 'Needs a PPE model (PPE_MODEL_PATH) on the server.', auto: false },
    { id: 'zone', name: 'Restricted Zone Monitoring', desc: 'Flags people whose feet are inside the hazardous area.', auto: true },
    { id: 'unsafe', name: 'Potential Unsafe Activity', desc: 'No automatic detector. Report these manually.', auto: false },
    { id: 'fire', name: 'Fire / Smoke Detection', desc: 'Needs a fire model (FIRE_MODEL_PATH) on the server.', auto: false },
  ],
}
