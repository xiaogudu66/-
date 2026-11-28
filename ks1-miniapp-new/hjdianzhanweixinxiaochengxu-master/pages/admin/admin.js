const auth = require('../../utils/auth');
const store = require('../../utils/store');
const offline = require('../../utils/offline');
const notice = require('../../utils/notice');
const remote = require('../../utils/remote');
const api = require('../../utils/api');

function buildLedgerText(roleInfo, stat, dailyList) {
    const lines = [];
    lines.push('【在线考试系统 · 考核台账】');
    lines.push('导出账号：' + (roleInfo.username || '') + '（' + roleInfo.name + '）'
        + (roleInfo.department ? ' / ' + roleInfo.department : ''));
    lines.push('人员总数：' + (stat.userCount || 0) + ' 人');
    lines.push('题库题目：' + (stat.questionCount || 0) + ' 道 · 试卷：' + (stat.paperCount || 0) + ' 套');
    lines.push('考试场次：' + (stat.examCount || 0) + ' 场 · 作答记录：' + (stat.recordCount || 0) + ' 条'
        + (stat.submittedCount ? '（已交卷 ' + stat.submittedCount + ' 条）' : ''));
    lines.push('平均分：' + (stat.avgScore || 0) + ' 分');
    lines.push('');
    lines.push('最近每日练习：');
    if (!dailyList || dailyList.length === 0) {
        lines.push('（暂无）');
    } else {
        dailyList.slice(0, 15).forEach(function (item) {
            lines.push('- ' + item.practiceDate + ' · ' + (item.title || '每日练习') + ' · 参与 '
                + (item.completedCount || 0) + '/' + (item.participantCount || 0) + ' 人');
        });
    }
    lines.push('');
    lines.push('（数据实时来自后端，导出时间：' + new Date().toLocaleString() + '）');
    return lines.join('\n');
}

Page({
    data: {
        roleInfo: {},
        roleOptions: [],
        matrix: [],
        pinDraft: '',
        departmentDraft: '',
        initialPinText: '',
        canViewLedger: false,
        canHandleLedger: false,
        canManageRole: false,
        canManageSystem: false,
        canExportData: false,
        canManageNotice: false,
        canManageCache: false,
        ledger: {},
        records: [],
        hasRecords: false,
        handleNoteDraft: '',
        auditList: [],
        hasAudit: false,
        offlineStats: {},
        pinRole: 'dept',
        pinOldDraft: '',
        pinNewDraft: '',
        pinOptions: [],
        adminStat: {},
        noticeDraft: { title: '', content: '' },
        loading: true,
    },

    onShow() {
        if (!api.requireLogin()) return;
        this.refresh();
    },

    refresh() {
        const page = this;
        page.setData({ loading: true });
        const tasks = [
            remote.adminStat().catch(function () { return {}; }),
            remote.adminDailyList(30).catch(function () { return []; }),
            remote.superNotices(1, 1, 10).catch(function () { return { records: [] }; }),
            auth.syncAudit(),
        ];
        Promise.all(tasks).then(function (result) {
            const stat = result[0] || {};
            const dailyList = result[1] || [];
            const noticePage = result[2] || {};
            const auditList = result[3] || [];
            const roleInfo = auth.getRoleInfo();
            page.setData({
                roleInfo: roleInfo,
                roleOptions: auth.getRoleOptions(),
                matrix: auth.getPermissionMatrix(),
                departmentDraft: roleInfo.department,
                initialPinText: '账号与密码由超级管理员在后台维护；如需修改密码，请联系管理员重置',
                canViewLedger: auth.can('viewLedger'),
                canHandleLedger: auth.can('manageSystem'),
                canManageRole: auth.can('manageRole'),
                canManageSystem: auth.can('manageSystem'),
                canExportData: auth.can('exportData'),
                canManageNotice: auth.can('manageNotice'),
                canManageCache: auth.can('viewLedger'),
                ledger: {
                    userCount: stat.userCount || 0,
                    questionCount: stat.questionCount || 0,
                    paperCount: stat.paperCount || 0,
                    examCount: stat.examCount || 0,
                    recordCount: stat.recordCount || 0,
                    submittedCount: stat.submittedCount || 0,
                    avgScore: stat.avgScore || 0,
                },
                records: dailyList.slice(0, 20).map(function (item) {
                    return {
                        id: item.id,
                        weekKey: String(item.practiceDate || ''),
                        weekText: (item.title || '每日练习') + ' · ' + item.practiceDate,
                        nickname: (item.completedCount || 0) + '/' + (item.participantCount || 0) + ' 人完成',
                        firstScore: item.questionCount + ' 题',
                        retakeScore: item.totalScore + ' 分',
                        finalScore: '',
                        reason: '参与人数 ' + (item.participantCount || 0) + '，完成 ' + (item.completedCount || 0),
                        state: 'recorded',
                        stateText: '已完成 ' + (item.completedCount || 0) + ' 人',
                        canHandle: false,
                        handler: '',
                        handleNote: '',
                        handledAtText: '',
                        dateText: String(item.practiceDate || ''),
                    };
                }),
                hasRecords: dailyList.length > 0,
                auditList: auditList.slice(0, 12),
                hasAudit: auditList.length > 0,
                offlineStats: offline.getStats(),
                noticeTotal: (noticePage && noticePage.total) || 0,
                loading: false,
            });
        }).catch(function (error) {
            page.setData({ loading: false });
            api.toast(error.message || '加载失败');
        });
    },

    onPinInput(event) {
        this.setData({ pinDraft: event.detail.value });
    },

    switchRole() {
        wx.showModal({
            title: '角色由账号决定',
            content: '后端通过账号角色鉴权，前端不支持切换。如需管理员权限，请使用管理员账号重新登录。',
            showCancel: false,
            confirmText: '知道了',
        });
    },

    onDepartmentInput(event) {
        this.setData({ departmentDraft: event.detail.value });
    },

    saveDepartment() {
        wx.showModal({
            title: '部门由后台维护',
            content: '人员部门信息在后台「人员管理」中维护，小程序端不提供修改。',
            showCancel: false,
            confirmText: '知道了',
        });
    },

    handleRecord() {
        wx.showModal({
            title: '台账由后端记录',
            content: '不合格台账已在服务器记录，后续将支持在管理后台按制度处置。',
            showCancel: false,
            confirmText: '知道了',
        });
    },

    onHandleNoteInput(event) {
        this.setData({ handleNoteDraft: event.detail.value });
    },

    exportLedger() {
        if (!auth.requirePermission('exportData')) return;
        const text = buildLedgerText(this.data.roleInfo, this.data.ledger, this.data.records);
        wx.setClipboardData({
            data: text,
            success: function () { api.toast('台账已复制'); },
        });
    },

    copyBroadcast() {
        if (!auth.requirePermission('manageNotice')) return;
        wx.setClipboardData({
            data: notice.buildBroadcastText(new Date()),
            success: function () { api.toast('通知文案已复制'); },
        });
    },

    goNotice() {
        wx.navigateTo({ url: '/pages/notice/notice' });
    },

    goOffline() {
        wx.navigateTo({ url: '/pages/offline/offline' });
    },

    refreshCache() {
        if (!auth.requirePermission('viewLedger')) return;
        const page = this;
        wx.showLoading({ title: '同步题库', mask: true });
        offline.buildCache().then(function (result) {
            wx.hideLoading();
            page.refresh();
            api.toast(result.message);
        }).catch(function (error) {
            wx.hideLoading();
            api.toast(error.message || '同步失败');
        });
    },

    onPinRoleTap() {
        wx.showToast({ title: '角色由账号决定', icon: 'none' });
    },

    onPinOldInput(event) { this.setData({ pinOldDraft: event.detail.value }); },
    onPinNewInput(event) { this.setData({ pinNewDraft: event.detail.value }); },

    savePin() {
        const oldPassword = this.data.pinOldDraft;
        const newPassword = this.data.pinNewDraft;
        if (!oldPassword || !newPassword) {
            api.toast('请输入原密码和新密码');
            return;
        }
        remote.changePassword(oldPassword, newPassword).then(function () {
            api.toast('密码已修改');
        }).catch(function (error) {
            api.toast(error.message || '修改失败');
        });
    },

    clearBusinessData() {
        wx.showModal({
            title: '业务数据在服务器',
            content: '成绩、错题与题库数据均保存在服务器，小程序端不能清空；如需清理请联系系统管理员。',
            showCancel: false,
            confirmText: '知道了',
        });
    },

    factoryReset() {
        const page = this;
        wx.showModal({
            title: '退出登录',
            content: '退出后需重新登录，本机只清除刷题进度与提醒已读状态。',
            confirmText: '退出登录',
            confirmColor: '#e05b4f',
            success: function (result) {
                if (!result.confirm) return;
                store.clearAll();
                api.clearLogin();
                wx.reLaunch({ url: api.LOGIN_PAGE });
            },
        });
    },

    goHome() {
        wx.switchTab({ url: '/pages/index/index' });
    },
});
