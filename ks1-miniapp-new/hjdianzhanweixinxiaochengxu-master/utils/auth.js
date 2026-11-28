// 角色与权限：由后端登录态决定，前端只做功能可见性控制。
// 真正的鉴权在后端（JWT + 接口级权限校验），前端无法伪造角色。

const api = require('./api');

const ROLES = [
    { id: 'staff', name: '普通员工', short: '员工', icon: '员', desc: '参加每日必练、周考与补考、题库刷题，查看本人成绩与个人题集' },
    { id: 'dept', name: '管理员', short: '管理', icon: '管', desc: '增加查看考核台账、导出记录、管理公告与练习配置' },
    { id: 'super', name: '超级管理员', short: '超管', icon: '超', desc: '增加题库维护、考试发布、规则配置、日志审计与系统维护' },
];

const PERMISSIONS = [
    { key: 'daily', label: '参加每日必练', desc: '工作日强制引导、查看本人完成情况' },
    { key: 'weekly', label: '参加周考与补考', desc: '周日开放、限时、防作弊' },
    { key: 'drill', label: '题库刷题', desc: '按题库分类逐题练习，即时解析' },
    { key: 'collection', label: '我的题集', desc: '错题与收藏题、专项反复练习' },
    { key: 'rank', label: '成绩榜', desc: '查看本人历次成绩记录' },
    { key: 'profile', label: '个人中心', desc: '个人资料与学习数据' },
    { key: 'viewLedger', label: '查看考核台账', desc: '每日完成情况、周考成绩与参考率' },
    { key: 'exportData', label: '导出报表', desc: '导出参与率与成绩 Excel' },
    { key: 'manageNotice', label: '发布公告', desc: '发布、编辑、上下架通知公告' },
    { key: 'manageQuestion', label: '维护题库', desc: '分类与题目的增删改查、批量导入' },
    { key: 'manageExam', label: '维护考试', desc: '创建考试、发布与组卷配置' },
    { key: 'manageConfig', label: '规则配置与日志', desc: '每日练习/周考规则、操作日志' },
    { key: 'manageSystem', label: '系统数据维护', desc: '超级管理员的系统级操作' },
];

const BASE_PERMISSIONS = ['daily', 'weekly', 'drill', 'collection', 'rank', 'profile'];
const DEPT_PERMISSIONS = ['viewLedger', 'exportData', 'manageNotice'];
const SUPER_PERMISSIONS = ['manageQuestion', 'manageExam', 'manageConfig', 'manageSystem'];

const MATRIX = {
    staff: BASE_PERMISSIONS,
    dept: BASE_PERMISSIONS.concat(DEPT_PERMISSIONS),
};
MATRIX.super = MATRIX.dept.concat(SUPER_PERMISSIONS);

function roleOf(user) {
    const u = user || api.getUser();
    if (!u) return 'staff';
    if (u.roleCode === 'SUPER_ADMIN') return 'super';
    if (u.roleCode === 'ADMIN') return 'dept';
    return 'staff';
}

function getRole() {
    return roleOf();
}

function roleName(id) {
    for (let i = 0; i < ROLES.length; i += 1) {
        if (ROLES[i].id === id) return ROLES[i].name;
    }
    return '普通员工';
}

function getRoleInfo() {
    const role = getRole();
    const user = api.getUser() || {};
    const info = ROLES.filter(function (item) { return item.id === role; })[0] || ROLES[0];
    return {
        id: role,
        name: info.name,
        short: info.short,
        icon: info.icon,
        desc: info.desc,
        department: user.deptName || '',
        username: user.username || '',
        realName: user.realName || user.username || '',
        permissionCount: MATRIX[role].length,
        isManager: role !== 'staff',
        isSuper: role === 'super',
    };
}

function getRoleOptions() {
    const current = getRole();
    return ROLES.map(function (role) {
        return {
            id: role.id,
            name: role.name,
            short: role.short,
            icon: role.icon,
            desc: role.desc,
            active: role.id === current,
            needPin: false,
            permissionCount: MATRIX[role.id].length,
        };
    });
}

function getPermissionMatrix() {
    return PERMISSIONS.map(function (item) {
        return {
            key: item.key,
            label: item.label,
            desc: item.desc,
            staff: MATRIX.staff.indexOf(item.key) >= 0,
            dept: MATRIX.dept.indexOf(item.key) >= 0,
            isSuper: MATRIX.super.indexOf(item.key) >= 0,
        };
    });
}

function can(permission) {
    return (MATRIX[getRole()] || []).indexOf(permission) >= 0;
}

function requirePermission(permission) {
    if (can(permission)) return true;
    wx.showModal({
        title: '无操作权限',
        content: '当前账号「' + getRoleInfo().name + '」无权执行此操作，请联系超级管理员分配权限。',
        showCancel: false,
        confirmText: '知道了',
    });
    return false;
}

function setRole() {
    return { ok: false, message: '角色由账号决定，请使用对应账号重新登录' };
}

function setPin() {
    return { ok: false, message: '口令由后端账号密码管理，请使用「修改密码」功能' };
}

function verifyPin() {
    return false;
}

function isPinCustomized() {
    return false;
}

function getDepartment() {
    const user = api.getUser() || {};
    return user.deptName || '';
}

function setDepartment() {
    return getDepartment();
}

function addAudit() {
    // 后端自动记录操作日志，前端不维护本机审计
}

function syncAudit() {
    return api.request('/api/v1/super/logs', { params: { page: 1, size: 20 }, silent: true })
        .then(function (page) {
            const rows = (page && page.records) || [];
            return rows.map(function (row) {
                return {
                    id: row.id,
                    action: row.action || '',
                    detail: row.detail || '',
                    role: row.userName || '',
                    nickname: row.userName || '',
                    timeText: String(row.createdAt || '').replace('T', ' ').slice(0, 16),
                };
            });
        })
        .catch(function () { return []; });
}

function getAuditList() {
    return [];
}

function resetAll() {
    api.clearLogin();
    return true;
}

module.exports = {
    ROLES: ROLES,
    PERMISSIONS: PERMISSIONS,
    DEFAULT_PIN: { dept: '', super: '' },
    getRole: getRole,
    getRoleInfo: getRoleInfo,
    getRoleOptions: getRoleOptions,
    getPermissionMatrix: getPermissionMatrix,
    setRole: setRole,
    setPin: setPin,
    verifyPin: verifyPin,
    isPinCustomized: isPinCustomized,
    can: can,
    requirePermission: requirePermission,
    getDepartment: getDepartment,
    setDepartment: setDepartment,
    getAuditList: getAuditList,
    syncAudit: syncAudit,
    addAudit: addAudit,
    resetAll: resetAll,
};
