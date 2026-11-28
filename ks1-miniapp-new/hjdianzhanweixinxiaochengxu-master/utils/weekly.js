// 周考规则与周信息。
// 周考的试卷、开放时间、题量、时长、合格分、作答次数全部由后端生成与配置。
// 这里只负责「本周是哪一周、今天是否周日」这类纯日期计算与规则文案展示。

const store = require('./store');

const QUESTION_COUNT = 40;
const FULL_SCORE = 100;
const PASS_SCORE = 90;
const EXAM_MINUTES = 45;
const MAX_SWITCHES = 3;
const WEEK_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function pad(value) {
    const number = Number(value) || 0;
    return number < 10 ? '0' + number : String(number);
}

function dateKey(date) {
    const d = date || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

function shortDate(key) {
    const parts = String(key).split('-');
    return Number(parts[1]) + '月' + Number(parts[2]) + '日';
}

function isoWeekNo(d) {
    const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dayNr = (target.getDay() + 6) % 7;
    target.setDate(target.getDate() - dayNr + 3);
    const firstThursday = new Date(target.getFullYear(), 0, 4);
    const firstDayNr = (firstThursday.getDay() + 6) % 7;
    firstThursday.setDate(firstThursday.getDate() - firstDayNr + 3);
    return 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 86400000));
}

// 一周以周一为起点，周日为该周考核日；同周内任意一天都映射到同一个 weekKey。
function getWeekInfo(date) {
    const d = date || new Date();
    const day = d.getDay();
    const delta = (7 - day) % 7;
    const sunday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
    const weekKey = dateKey(sunday);
    const isOpen = day === 0;
    return {
        dateKey: dateKey(d),
        dayLabel: WEEK_LABELS[day],
        weekKey: weekKey,
        weekNo: isoWeekNo(sunday),
        sundayText: shortDate(weekKey),
        label: shortDate(weekKey) + ' · 第 ' + isoWeekNo(sunday) + ' 周周考',
        isOpen: isOpen,
        daysUntilOpen: delta,
        openText: isOpen
            ? '今日 00:00–24:00 开放'
            : (delta === 1 ? '明日（周日）开放' : delta + ' 天后（' + shortDate(weekKey) + ' 周日）开放'),
    };
}

function isOpenOn(date) {
    return getWeekInfo(date).isOpen;
}

function isPass(score, passScore) {
    return Number(score) >= (passScore || PASS_SCORE);
}

// 本周周考信息（来自后端考试列表）+ 我的考核状态
function getWeekStatus(date) {
    const info = getWeekInfo(date);
    const status = store.getWeeklyStatus(info.weekKey);
    return { info: info, status: status };
}

function getRules() {
    return [
        { title: '开放时间', text: '每周日 00:00–24:00 固定开放，其余时间只能查看规则与考核记录，不能开考。' },
        { title: '试卷构成', text: '按题库分类比例由后端智能组卷，单选 / 多选 / 判断混合；折算百分制，满分 100 分。' },
        { title: '考核时限', text: '限时作答，时间到自动交卷；交卷后系统自动阅卷、实时出分并逐题显示标准答案与专业解析。' },
        { title: '防作弊', text: '考试期间禁止切屏、退出或返回；切屏累计 ' + MAX_SWITCHES + ' 次即强制自动交卷并记录违规次数。' },
        { title: '合格标准', text: PASS_SCORE + ' 分及以上为合格（实际合格分以考试配置为准）。' },
        { title: '补考规则', text: '首次考核不及格者，当日可参加补考（补考另行组卷）；补考仍不合格，按相关制度记录。' },
    ];
}

// 组卷比例：按题库分类题量展示
function getRatio() {
    return store.getCategories()
        .filter(function (item) { return item.categoryId !== null && item.categoryId !== undefined; })
        .map(function (item) {
            return {
                topic: String(item.categoryId),
                label: item.categoryName || '题库',
                count: item.questionCount || 0,
                percent: '',
            };
        });
}

module.exports = {
    QUESTION_COUNT: QUESTION_COUNT,
    FULL_SCORE: FULL_SCORE,
    PASS_SCORE: PASS_SCORE,
    EXAM_MINUTES: EXAM_MINUTES,
    MAX_SWITCHES: MAX_SWITCHES,
    dateKey: dateKey,
    shortDate: shortDate,
    getWeekInfo: getWeekInfo,
    getWeekStatus: getWeekStatus,
    isOpenOn: isOpenOn,
    isPass: isPass,
    getRules: getRules,
    getRatio: getRatio,
};
