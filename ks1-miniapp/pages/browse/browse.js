const api = require('../../utils/api');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function quTypeText(quType) {
  if (quType === 2) return '多选题';
  if (quType === 3) return '判断题';
  return '单选题';
}

function difficultyText(d) {
  if (d === 1) return '简单';
  if (d === 3) return '困难';
  return '中等';
}

Page({
  data: {
    categories: [],
    filterCategoryId: null,
    questions: [],
    page: 1,
    size: 20,
    total: 0,
    hasMore: false,
    loading: false,
    // 练习模式
    started: false,
    currentIndex: 0,
    totalCount: 0,
    currentQuestion: null,
    selectedOption: null,
    selectedLabel: '',
    showResult: false,
    isCorrect: false,
    rightAnswer: '',
    analysis: '',
    hasNext: false,
    finished: false,
    correctCount: 0,
    autoSubmitTimer: null,
    // 滑动手势
    touchStartX: 0,
    touchEndX: 0
  },

  onLoad() {
    if (!api.requireLogin()) return;
    this.loadCategories();
    this.loadQuestions();
  },

  onPullDownRefresh() {
    this.setData({ page: 1, questions: [] });
    this.loadQuestions().then(() => wx.stopPullDownRefresh());
  },

  loadCategories() {
    // 固定7个分类
    const categories = [
      { key: 'all', categoryName: '所有题目', count: 0 },
      { key: '4', id: 4, categoryName: '高压作业证', count: 0 },
      { key: '5', id: 5, categoryName: '低压作业证', count: 0 },
      { key: '6', id: 6, categoryName: '安全生产', count: 0 },
      { key: '7', id: 7, categoryName: '省调度证', count: 0 },
      { key: '8', id: 8, categoryName: '登高作业证', count: 0 },
      { key: '9', id: 9, categoryName: '"两个细则"考核', count: 0 }
    ];
    // 获取每个分类的题目数量
    Promise.all(
      categories.filter(c => c.id).map(c => 
        api.request(`/api/v1/student/questions/browse?categoryId=${c.id}&page=1&size=1`)
          .then(res => ({ key: c.key, total: res.total || 0 }))
          .catch(() => ({ key: c.key, total: 0 }))
      )
    ).then(results => {
      results.forEach(r => {
        const cat = categories.find(c => c.key === r.key);
        if (cat) cat.count = r.total;
      });
      // 计算总数
      const total = categories.reduce((sum, c) => sum + c.count, 0);
      categories[0].count = total;
      this.setData({ categories, total });
    }).catch(err => api.toast(err.message));
  },

  selectCategory(e) {
    const key = e.currentTarget.dataset.key;
    const id = key === 'all' ? null : Number(key);
    this.setData({ filterCategoryId: id });
  },

  loadQuestions() {
    if (this.data.loading) return Promise.resolve();
    this.setData({ loading: true });
    let url = `/api/v1/student/questions/browse?page=${this.data.page}&size=${this.data.size}`;
    if (this.data.filterCategoryId) {
      url += `&categoryId=${this.data.filterCategoryId}`;
    }
    return api.request(url).then(res => {
      const records = (res.records || []).map(q => ({
        ...q,
        typeText: quTypeText(q.quType),
        difficultyText: difficultyText(q.difficulty),
        options: (q.options || []).map((o, i) => ({
          ...o,
          label: LETTERS.charAt(i)
        }))
      }));
      const questions = this.data.page === 1 ? records : [...this.data.questions, ...records];
      const total = res.total || 0;
      this.setData({
        questions,
        total,
        hasMore: questions.length < total,
        loading: false
      });
    }).catch(err => {
      api.toast(err.message);
      this.setData({ loading: false });
      return Promise.reject(err);
    });
  },

  loadMore() {
    this.setData({ page: this.data.page + 1 });
    this.loadQuestions();
  },

  startPractice() {
    if (this.data.loading) return;
    this.setData({ loading: true });
    
    // 加载该分类的全部题目（不限数量）
    const catParam = this.data.filterCategoryId ? `categoryId=${this.data.filterCategoryId}` : '';
    api.request(`/api/v1/student/questions/practice?${catParam}&count=999`)
      .then(list => {
        if (!list || list.length === 0) {
          api.toast('暂无可练习的题目');
          this.setData({ loading: false });
          return;
        }
        const questions = list.map((q, i) => {
          const mappedOptions = (q.options || []).map((o, j) => ({
            id: o.id,
            optionText: o.optionText,
            label: LETTERS.charAt(j),
            selected: false
          }));
          return {
            questionId: q.questionId,
            quType: q.quType,
            content: q.content,
            categoryName: q.categoryName,
            typeText: quTypeText(q.quType),
            index: q.index,
            totalCount: q.totalCount,
            options: mappedOptions
          };
        });
        console.log('第一题选项:', questions[0].options);
        console.log('第一题完整数据:', JSON.stringify(questions[0]));
        this.setData({
          started: true,
          questions: [],
          currentIndex: 0,
          totalCount: questions.length,
          currentQuestion: questions[0],
          hasNext: questions.length > 1,
          selectedOption: null,
          showResult: false,
          finished: false,
          correctCount: 0,
          practiceQuestions: questions,
          loading: false
        });
        console.log('setData后currentQuestion.options:', this.data.currentQuestion.options);
      })
      .catch(err => {
        api.toast(err.message);
        this.setData({ loading: false });
      });
  },

  isSelected(optId) {
    const sel = this.data.selectedOption;
    if (!sel) return false;
    // 单选时 sel 是数字，多选时是逗号分隔字符串
    if (typeof sel === 'number') {
      return sel === optId;
    }
    return sel.split(',').includes(String(optId));
  },

  onTouchStart(e) {
    this.setData({ touchStartX: e.touches[0].clientX });
  },

  onTouchEnd(e) {
    const deltaX = e.changedTouches[0].clientX - this.data.touchStartX;
    // 右滑（deltaX > 50）→ 上一题
    if (deltaX > 50) {
      if (this.data.currentIndex > 0) {
        this.prevQuestion();
      }
    }
    // 左滑（deltaX < -50）→ 显示解析或下一题
    else if (deltaX < -50) {
      if (!this.data.showResult && this.data.selectedOption) {
        // 已选择但未提交 → 显示解析
        this.submitAnswer();
      } else if (this.data.showResult) {
        // 已显示解析 → 下一题
        this.nextQuestion();
      }
    }
  },

  prevQuestion() {
    const prevIndex = this.data.currentIndex - 1;
    this.setData({
      currentIndex: prevIndex,
      currentQuestion: this.data.practiceQuestions[prevIndex],
      selectedOption: null,
      selectedLabel: '',
      showResult: true, // 显示上一题的结果
      autoSubmitTimer: null
    });
  },

  selectOption(e) {
    if (this.data.showResult) return;
    const id = e.currentTarget.dataset.id;
    const label = e.currentTarget.dataset.label;
    const q = this.data.currentQuestion;
    if (!q) return;

    // 清除之前的定时器
    if (this.data.autoSubmitTimer) {
      clearTimeout(this.data.autoSubmitTimer);
    }

    // 单选/判断：切换选项并立即提交
    if (q.quType === 1 || q.quType === 3) {
      // 更新选项的 selected 状态
      const newOptions = q.options.map(opt => ({
        ...opt,
        selected: opt.id === id
      }));
      this.setData({
        'currentQuestion.options': newOptions,
        selectedOption: id,
        selectedLabel: label
      });
      // 延迟100ms提交，让用户看到选中效果
      setTimeout(() => this.submitAnswer(), 100);
    } else {
      // 多选：切换选中状态
      const currentId = this.data.selectedOption;
      const currentLabel = this.data.selectedLabel;
      if (currentId && String(currentId).includes(String(id))) {
        // 取消选中
        const ids = String(currentId).split(',').filter(i => i !== String(id));
        const labels = String(currentLabel).split(',').filter(l => l !== label);
        const newOptions = q.options.map(opt => ({
          ...opt,
          selected: ids.includes(String(opt.id))
        }));
        this.setData({
          'currentQuestion.options': newOptions,
          selectedOption: ids.join(','),
          selectedLabel: labels.join(',')
        });
      } else {
        // 新增选中
        const newId = currentId ? `${currentId},${id}` : String(id);
        const newLabel = currentLabel ? `${currentLabel},${label}` : label;
        const newOptions = q.options.map(opt => ({
          ...opt,
          selected: newId.split(',').includes(String(opt.id))
        }));
        this.setData({
          'currentQuestion.options': newOptions,
          selectedOption: newId,
          selectedLabel: newLabel
        });
      }
    }
  },

  submitAnswer() {
    if (!this.data.selectedOption || this.data.showResult) return;
    const q = this.data.currentQuestion;
    if (!q) return;

    const answerText = this.data.selectedLabel || '';

    api.request('/api/v1/student/questions/practice/check', {
      method: 'POST',
      data: { questionId: q.questionId, answerText }
    }).then(result => {
      if (result.isCorrect) {
        // 正确：短暂显示选中后下一题
        setTimeout(() => this.nextQuestion(), 300);
      } else {
        // 错误：显示解析，保留选中状态
        this.setData({
          showResult: true,
          isCorrect: false,
          rightAnswer: result.rightAnswer,
          analysis: result.analysis || ''
        });
      }
    }).catch(err => api.toast(err.message));
  },

  nextQuestion() {
    const nextIndex = this.data.currentIndex + 1;
    if (nextIndex >= this.data.totalCount) {
      this.setData({ finished: true });
      return;
    }
    // 重置下一题所有选项的 selected 状态
    const nextQ = this.data.practiceQuestions[nextIndex];
    const resetOptions = nextQ.options.map(opt => ({ ...opt, selected: false }));
    const newPracticeQuestions = [...this.data.practiceQuestions];
    newPracticeQuestions[nextIndex] = { ...nextQ, options: resetOptions };
    
    this.setData({
      currentIndex: nextIndex,
      practiceQuestions: newPracticeQuestions,
      currentQuestion: { ...nextQ, options: resetOptions },
      selectedOption: null,
      selectedLabel: '',
      showResult: false,
      hasNext: nextIndex < this.data.totalCount - 1,
      autoSubmitTimer: null
    });
  },

  restart() {
    // 重新开始：回到浏览模式
    this.setData({
      started: false,
      finished: false,
      page: 1,
      questions: []
    });
    this.loadQuestions();
  }
});
