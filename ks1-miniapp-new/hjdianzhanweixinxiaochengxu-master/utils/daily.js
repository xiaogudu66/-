// 工作日历（本地展示用）+ 每日练习入口（题目与状态来自后端）。
// 每日练习的组卷、题量、时长、合格分全部由后端规则配置决定，前端不再本地组卷。

const store = require('./store');

// 2026 年法定放假区间（含调休形成的连休日），仅用于界面上的工作日提示。
const HOLIDAY_RANGES_2026 = [
    { start: '2026-01-01', end: '2026-01-03', name: '元旦' },
    { start: '2026-02-15', end: '2026-02-23', name: '春节' },
    { start: '2026-04-04', end: '2026-04-06', name: '清明节' },
    { start: '2026-05-01', end: '2026-05-05', name: '劳动节' },
    { start: '2026-06-19', end: '2026-06-21', name: '端午节' },
    { start: '2026-09-25', end: '2026-09-27', name: '中秋节' },
    { start: '2026-10-01', end: '2026-10-07', name: '国庆节' },
];

// 2026 年因调休需要上班的周末
const MAKEUP_WORKDAYS_2026 = [
    '2026-01-04', '2026-02-14', '2026-02-28',
    '2026-05-09', '2026-09-20', '2026-10-10',
];

const WEEK_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function pad(value) {
    const number = Number(value) || 0;
    return number < 10 ? '0' + number : String(number);
}

function dateKey(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function dayLabel(date) {
    return WEEK_LABELS[(date || new Date()).getDay()];
}

function shortDate(key) {
    const parts = String(key).split('-');
    return Number(parts[1]) + '月' + Number(parts[2]) + '日';
}

function isMakeupWorkday(key) {
    return MAKEUP_WORKDAYS_2026.indexOf(key) >= 0;
}

function holidayNameOf(key) {
    for (let i = 0; i < HOLIDAY_RANGES_2026.length; i += 1) {
        const range = HOLIDAY_RANGES_2026[i];
        if (key >= range.start && key <= range.end) return range.name;
    }
    return '';
}

function getCalendar(date) {
    const d = date || new Date();
    const key = dateKey(d);
    const year = d.getFullYear();
    const week = d.getDay();
    const weekend = week === 0 || week === 6;
    const makeup = year === 2026 && isMakeupWorkday(key);
    const holiday = year === 2026 ? holidayNameOf(key) : '';
    const hasCalendar = year === 2026;
    let isWorkday;
    if (makeup) isWorkday = true;
    else if (holiday) isWorkday = false;
    else isWorkday = !weekend;

    let reason = '工作日 · 今日必练';
    if (makeup) reason = '调休上班日 · 今日必练';
    else if (holiday) reason = holiday + '假期 · 自愿练习';
    else if (weekend) reason = '周末 · 自愿练习';

    return {
        dateKey: key,
        dayLabel: dayLabel(d),
        shortDate: shortDate(key),
        isWorkday: isWorkday,
        required: isWorkday,
        holidayName: holiday,
        isMakeupWorkday: makeup,
        reason: reason,
        calendarNote: hasCalendar ? '' : '当前年份未配置法定节假日表，暂按周末规则判断',
    };
}

// 今日练习信息（后端返回）；没有生成练习时返回 null。
function getTodayPractice() {
    return store.getDailyInfo();
}

// 每日练习列表（后端最近 30 天）
function getHistory() {
    return store.getDailyMap();
}

module.exports = {
    HOLIDAY_RANGES_2026: HOLIDAY_RANGES_2026,
    MAKEUP_WORKDAYS_2026: MAKEUP_WORKDAYS_2026,
    dateKey: dateKey,
    dayLabel: dayLabel,
    shortDate: shortDate,
    getCalendar: getCalendar,
    getTodayPractice: getTodayPractice,
    getHistory: getHistory,
};
