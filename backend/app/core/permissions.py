ROLES = ["Super Admin", "Security Admin", "Security Operator", "Viewer"]
PERMISSIONS = [
    "View dashboard", "View live cameras", "Run video analysis", "Update incident status",
    "Manage zones", "Generate reports", "Manage users", "Change system settings",
]
DEFAULT_MATRIX = {
    "Super Admin": [True] * 8,
    "Security Admin": [True, True, True, True, True, True, False, False],
    "Security Operator": [True, True, True, True, False, False, False, False],
    "Viewer": [True, True, False, False, False, False, False, False],
}
SEVERITIES = ["Critical", "High", "Medium", "Low"]
STATUSES = ["New", "Under Review", "Verified", "Resolved", "Dismissed"]
TYPES = ["Restricted Entry", "PPE Violation", "Unauthorized Access", "Fire / Smoke", "Others"]
ENVS = ["campus", "industry"]
ZONE_TYPES = ["Public Zone", "Restricted Zone", "High-Security Zone"]
ZONE_STATUSES = ["Normal", "Attention", "Alert"]
OPEN_STATUSES = ["New", "Under Review"]
