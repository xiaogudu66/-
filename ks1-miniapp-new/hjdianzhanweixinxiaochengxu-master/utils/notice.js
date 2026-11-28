// 提醒中心：后端公告 + 依据后端练习/考试状态生成的待办提醒。
// 公告由管理员在后台发布；每日练习、周考提醒按当前后端状态实时组合。

const daily = require('./daily');
const weekly = require('./weekly');
const store = require('./store');
const adapter = require('./adapter');

const TYPE_META = {
    notice: { label: '系统公告', icon: '告', tone: 'gray' },
    daily: { label: '每日练习', icon: '练', tone: 'blue' },
    weekly: { label: '周考通知', icon: '考', tone: 'purple' },
    retake: { label: '补考提醒', icon: '补', tone: 'red' },
    preview: { label: '周考预告', icon: '预', tone: 'gray' },
    result: { label: '考核结果', icon: '结', tone: 'green' },
};

const LEVEL_META = {
    urgent: { text: '紧急', tone: 'red' },
    high: { text: '必做', tone: 'blue' },
    normal: { text: '提醒', tone: 'purple' },
    low: { text: '预告', tone: 'gray' },
};

function makeNotice(id, type, level, title, body, timeText, actionText, url, dateKey) {
    const meta = TYPE_META[type] || TYPE_META.preview;
    const levelMeta = LEVEL_META[level] || LEVEL_META.low;
    return {
        id: id,
        type: type,
        typeLabel: meta.label,
        icon: meta.icon,
        tone: meta.tone,
        level: level,
        levelText: levelMeta.text,
        levelTone: levelMeta.tone,
        title: title,
        body: body,
        timeText: timeText,
        actionText: actionText,
        url: url,
        dateKey: dateKey,
        read: false,
    };
}

function buildNotices(now) {
    const list = [];

    // 后端公告（管理员发布）
    (store.getNotices() || []).forEach(function (row) {
        list.push(makeNotice(
            'notice:' + row.id,
            'notice',
            'normal',
            row.title || '系统公告',
            row.content || '',
            adapter.formatTime(row.createdAt),
            '查看详情',
            '',
            String(row.createdAt || '').slice(0, 10)
        ));
    });

    // 每日练习提醒
    const practice = store.getDailyInfo();
    if (practice) {
        if (!practice.completed) {
            list.push(makeNotice(
                'daily:' + practice.dateKey,
                'daily',
                practice.required ? 'high' : 'low',
                practice.required ? '今日必练尚未完成' : '今日练习可自愿完成',
                practice.dateKey + ' · ' + practice.questionCount + ' 题 · 满分 ' + practice.totalScore + ' 分'
                    + (practice.required ? '，工作日须完成' : '，节假日不强制'),
                practice.required ? '当日 24:00 前完成' : '假期随时可练',
                '去完成',
                '/pages/exam/exam?mode=daily',
                practice.dateKey
            ));
        }
    } else {
        const calendar = daily.getCalendar(now);
        list.push(makeNotice(
            'daily-empty:' + calendar.dateKey,
            'daily',
            'low',
            '今日尚未生成练习卷',
            calendar.shortDate + ' ' + calendar.dayLabel + ' · ' + calendar.reason,
            '等待管理员生成',
            '查看题库',
            '/pages/index/index',
            calendar.dateKey
        ));
    }

    // 周考提醒
    const week = weekly.getWeekInfo(now);
    const status = store.getWeeklyStatus(week.weekKey);
    if (status.examId) {
        if (status.canStart) {
            list.push(makeNotice(
                'weekly:' + week.weekKey,
                'weekly',
                'high',
                '本周周考已开放',
                status.questionCount + ' 题 · 限时 ' + status.durationMinutes + ' 分钟 · '
                    + status.passScore + ' 分合格 · 切屏 ' + weekly.MAX_SWITCHES + ' 次自动交卷',
                '周日 00:00–24:00 开放 · 仅限当日',
                '进入周考',
                '/pages/weekly/weekly',
                week.weekKey
            ));
        } else if (status.canRetake) {
            const late = now.getHours() >= 18;
            list.push(makeNotice(
                'retake:' + week.weekKey,
                'retake',
                'urgent',
                late ? '补考今晚截止，请尽快完成' : '首考不合格，当日可补考 1 次',
                '首考 ' + (status.first ? status.first.score : 0) + ' 分，未达 '
                    + status.passScore + ' 分合格线；补考沿用同一份试卷，仍不合格将按相关制度记录',
                '仅当日 1 次机会 · 24:00 截止',
                '去补考',
                '/pages/weekly/weekly',
                week.weekKey
            ));
        } else if (status.status === 'retake_failed') {
            list.push(makeNotice(
                'result:' + week.weekKey,
                'result',
                'normal',
                '本周考核未合格，已记入台账',
                '补考仍未达到 ' + status.passScore + ' 分，可在周考中心查看考核记录',
                '后端已记录',
                '查看台账',
                '/pages/weekly/weekly',
                week.weekKey
            ));
        }
    } else {
        list.push(makeNotice(
            'preview:' + week.weekKey,
            'preview',
            'low',
            '本周周考待开放',
            week.openText + ' · 周日 00:00 开放，请提前复习各题库',
            '每周日固定开放',
            '查看规则',
            '/pages/weekly/weekly',
            week.weekKey
        ));
    }
    return list;
}

function getNoticeList(date) {
    const readMap = store.getNoticeReadMap();
    return buildNotices(date).map(function (item) {
        item.read = !!readMap[item.id];
        return item;
    });
}

function getSummary(date) {
    const list = getNoticeList(date);
    let unread = 0;
    let urgent = 0;
    list.forEach(function (item) {
        if (!item.read) unread += 1;
        if (!item.read && (item.level === 'urgent' || item.level === 'high')) urgent += 1;
    });
    return {
        total: list.length,
        unread: unread,
        urgent: urgent,
        badgeText: unread > 99 ? '99+' : String(unread),
        text: unread > 0
            ? (urgent > 0 ? urgent + ' 项待办需优先处理' : unread + ' 条新提醒')
            : '今日提醒已全部处理',
    };
}

function markRead(id) {
    store.markNoticeRead(id);
    return getSummary();
}

function markAll(date) {
    const ids = buildNotices(date).map(function (item) { return item.id; });
    store.markAllNoticesRead(ids);
    return getSummary();
}

function buildBroadcastText(date) {
    const now = date || new Date();
    const practice = store.getDailyInfo();
    const week = weekly.getWeekInfo(now);
    const status = store.getWeeklyStatus(week.weekKey);
    const lines = [];
    lines.push('【在线考试系统 · ' + week.dayLabel + ' 提醒】');
    if (practice) {
        lines.push('1. 每日练习：' + practice.questionCount + ' 题，满分 ' + practice.totalScore + ' 分，'
            + (practice.required ? '工作日必做，请当日完成。' : '节假日自愿练习。'));
    } else {
        lines.push('1. 每日练习：今日暂未生成，请等待管理员发布。');
    }
    if (status.examId) {
        lines.push('2. 周考：今日开放，' + status.questionCount + ' 题 / ' + status.durationMinutes
            + ' 分钟 / ' + status.passScore + ' 分合格，切屏超限自动交卷。');
        if (status.canRetake) lines.push('3. 补考：首考不合格，当日仅 1 次补考机会，24:00 截止，请立即参加。');
        else lines.push('3. 补考：本周暂无待补考事项。');
    } else {
        lines.push('2. 周考：' + week.openText + '，周日 00:00 固定开放，请提前复习。');
        lines.push('3. 补考：首考不合格当日 1 次，逾期按相关制度记录。');
    }
    return lines.join('\n');
}

function syncTabBarBadge() {
    const unread = getSummary().unread;
    if (typeof wx.setTabBarBadge !== 'function') return unread;
    if (unread > 0) {
        wx.setTabBarBadge({ index: 0, text: unread > 99 ? '99+' : String(unread), fail: function () {} });
    } else if (typeof wx.removeTabBarBadge === 'function') {
        wx.removeTabBarBadge({ index: 0, fail: function () {} });
    }
    return unread;
}

module.exports = {
    TYPE_META: TYPE_META,
    getNoticeList: getNoticeList,
    getSummary: getSummary,
    syncTabBarBadge: syncTabBarBadge,
    markRead: markRead,
    markAll: markAll,
    buildBroadcastText: buildBroadcastText,
};
