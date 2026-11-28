package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.ks1.exam.common.BizException;
import com.ks1.exam.common.PageResult;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.CategoryMapper;
import com.ks1.exam.domain.mapper.PaperQuestionMapper;
import com.ks1.exam.domain.mapper.QuestionMapper;
import com.ks1.exam.domain.mapper.QuestionOptionMapper;
import com.ks1.exam.domain.mapper.WrongBookMapper;
import com.ks1.exam.dto.QuestionDtos;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 题库分类、题目与选项
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class QuestionService {

    private static final String LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    /** 题号行：1.题干 / 01、题干 */
    private static final Pattern QUESTION_LINE = Pattern.compile("^\\s*(\\d{1,3})\\s*[.．、)）]\\s*(.+)$");
    /** 选项行：A．选项 / A.选项 / A、选项 */
    private static final Pattern OPTION_LINE = Pattern.compile("^\\s*([A-Ha-h])\\s*[.．、)）]\\s*(.+)$");
    /** 答案行：01  C / 1.AB / 01 正确 */
    private static final Pattern ANSWER_KEY_LINE = Pattern.compile(
            "^\\s*(\\d{1,3})\\s*[.．、)）]?\\s*([A-Ha-h]{1,8}|正确|错误|对|错|√|×)\\s*$");
    /** 同一行内多组答案：01 C 02 A */
    private static final Pattern ANSWER_KEY_PAIR = Pattern.compile(
            "(\\d{1,3})\\s*[.．、)）]?\\s*([A-Ha-h]{1,8}|正确|错误|对|错|√|×)");
    /** 题内答案行：答案：A / 【答案】ABCD */
    private static final Pattern INLINE_ANSWER_LINE = Pattern.compile(
            "^[【\\[]?\\s*(?:答案|正确答案|参考答案)\\s*[】\\]]?\\s*[：:]?\\s*([A-Ha-h]{1,8}|正确|错误|对|错|√|×)\\s*$");

    private final CategoryMapper categoryMapper;
    private final QuestionMapper questionMapper;
    private final QuestionOptionMapper optionMapper;
    private final PaperQuestionMapper paperQuestionMapper;
    private final OperationLogService operationLogService;
    private final WrongBookMapper wrongBookMapper;

    public List<Entities.Category> listCategories() {
        return categoryMapper.selectList(new LambdaQueryWrapper<Entities.Category>()
                .orderByAsc(Entities.Category::getSortNo).orderByAsc(Entities.Category::getId));
    }

    public Long saveCategory(Long id, QuestionDtos.SaveCategoryRequest request) {
        Entities.Category category = new Entities.Category();
        category.setCategoryName(request.getCategoryName());
        category.setSortNo(request.getSortNo() == null ? 0 : request.getSortNo());
        category.setRemark(request.getRemark());
        if (id == null) {
            categoryMapper.insert(category);
            return category.getId();
        }
        category.setId(id);
        categoryMapper.updateById(category);
        return id;
    }

    public void deleteCategory(Long id) {
        Long used = questionMapper.selectCount(new LambdaQueryWrapper<Entities.Question>()
                .eq(Entities.Question::getCategoryId, id));
        if (used != null && used > 0) {
            throw new BizException("该分类下还有题目，不能删除");
        }
        categoryMapper.deleteById(id);
    }

    public PageResult<QuestionDtos.QuestionView> page(Long categoryId, Integer quType, String keyword,
                                                      long pageNo, long pageSize) {
        LambdaQueryWrapper<Entities.Question> wrapper = new LambdaQueryWrapper<>();
        if (categoryId != null) {
            wrapper.eq(Entities.Question::getCategoryId, categoryId);
        }
        if (quType != null) {
            wrapper.eq(Entities.Question::getQuType, quType);
        }
        if (StringUtils.hasText(keyword)) {
            wrapper.like(Entities.Question::getContent, keyword.trim());
        }
        wrapper.orderByDesc(Entities.Question::getId);
        Page<Entities.Question> result = questionMapper.selectPage(new Page<>(pageNo, pageSize), wrapper);

        List<Long> ids = result.getRecords().stream().map(Entities.Question::getId).toList();
        Map<Long, List<QuestionDtos.OptionView>> options = optionsOf(ids);
        Map<Long, String> categoryNames = categoryNames();
        List<QuestionDtos.QuestionView> rows = result.getRecords().stream()
                .map(q -> new QuestionDtos.QuestionView(q.getId(), q.getCategoryId(),
                        categoryNames.get(q.getCategoryId()), q.getQuType(), q.getContent(), q.getAnalysis(),
                        options.getOrDefault(q.getId(), List.of()), q.getUpdatedAt(), q.getDifficulty(), q.getTags()))
                .toList();
        return new PageResult<>(result.getTotal(), rows);
    }

    public QuestionDtos.QuestionView detail(Long id) {
        Entities.Question q = questionMapper.selectById(id);
        if (q == null) {
            throw new BizException("题目不存在");
        }
        return new QuestionDtos.QuestionView(q.getId(), q.getCategoryId(), categoryNames().get(q.getCategoryId()),
                q.getQuType(), q.getContent(), q.getAnalysis(), optionsOf(List.of(id)).getOrDefault(id, List.of()),
                q.getUpdatedAt(), q.getDifficulty(), q.getTags());
    }

    /** 题库浏览：按分类分页查询（含选项，供学员端查看） */
    public QuestionDtos.QuestionPageResult browseQuestions(Long categoryId, int pageNo, int pageSize) {
        LambdaQueryWrapper<Entities.Question> wrapper = new LambdaQueryWrapper<>();
        if (categoryId != null) {
            wrapper.eq(Entities.Question::getCategoryId, categoryId);
        }
        // 只查有选项的题目
        wrapper.inSql(Entities.Question::getId, "SELECT question_id FROM t_option");
        wrapper.orderByDesc(Entities.Question::getId);
        Page<Entities.Question> result = questionMapper.selectPage(new Page<>(pageNo, pageSize), wrapper);

        List<Long> ids = result.getRecords().stream().map(Entities.Question::getId).toList();
        Map<Long, List<QuestionDtos.OptionView>> options = optionsOf(ids);
        Map<Long, String> categoryNames = categoryNames();
        List<QuestionDtos.QuestionView> rows = result.getRecords().stream()
                .map(q -> new QuestionDtos.QuestionView(q.getId(), q.getCategoryId(),
                        categoryNames.get(q.getCategoryId()), q.getQuType(), q.getContent(), q.getAnalysis(),
                        options.getOrDefault(q.getId(), List.of()), q.getUpdatedAt(), q.getDifficulty(), q.getTags()))
                .toList();
        return new QuestionDtos.QuestionPageResult(result.getTotal(), rows);
    }

    /** 学员端：题库分类及各分类可用题量（只统计有选项的题目） */
    public List<QuestionDtos.CategoryStat> categoryStats() {
        List<Entities.Category> categories = listCategories();
        List<Entities.Question> questions = questionMapper.selectList(new LambdaQueryWrapper<Entities.Question>()
                .inSql(Entities.Question::getId, "SELECT question_id FROM t_option"));
        Map<Long, Long> counts = new HashMap<>();
        for (Entities.Question q : questions) {
            if (q.getCategoryId() == null) {
                continue;
            }
            counts.merge(q.getCategoryId(), 1L, Long::sum);
        }
        List<QuestionDtos.CategoryStat> rows = new ArrayList<>();
        long total = 0L;
        for (Entities.Category category : categories) {
            long count = counts.getOrDefault(category.getId(), 0L);
            total += count;
            rows.add(new QuestionDtos.CategoryStat(category.getId(), category.getCategoryName(),
                    category.getRemark(), count));
        }
        rows.add(0, new QuestionDtos.CategoryStat(null, "全部题目", "全部题库", total));
        return rows;
    }

    @Transactional
    public Long create(QuestionDtos.SaveQuestionRequest request) {
        Entities.Question question = new Entities.Question();
        question.setCategoryId(request.getCategoryId());
        question.setQuType(request.getQuType());
        question.setContent(request.getContent());
        question.setAnalysis(request.getAnalysis());
        question.setDifficulty(normalizeDifficulty(request.getDifficulty()));
        question.setTags(request.getTags());
        questionMapper.insert(question);
        saveOptions(question.getId(), request);
        return question.getId();
    }

    @Transactional
    public void update(Long id, QuestionDtos.SaveQuestionRequest request) {
        Entities.Question exists = questionMapper.selectById(id);
        if (exists == null) {
            throw new BizException("题目不存在");
        }
        Entities.Question question = new Entities.Question();
        question.setId(id);
        question.setCategoryId(request.getCategoryId());
        question.setQuType(request.getQuType());
        question.setContent(request.getContent());
        question.setAnalysis(request.getAnalysis());
        question.setDifficulty(normalizeDifficulty(request.getDifficulty()));
        question.setTags(request.getTags());
        questionMapper.updateById(question);

        optionMapper.delete(new LambdaQueryWrapper<Entities.QuestionOption>()
                .eq(Entities.QuestionOption::getQuestionId, id));
        saveOptions(id, request);
    }

    @Transactional
    public void delete(Long id) {
        Long used = paperQuestionMapper.selectCount(new LambdaQueryWrapper<Entities.PaperQuestion>()
                .eq(Entities.PaperQuestion::getQuestionId, id));
        if (used != null && used > 0) {
            throw new BizException("该题目已被试卷使用，请先从试卷中移除");
        }
        optionMapper.delete(new LambdaQueryWrapper<Entities.QuestionOption>()
                .eq(Entities.QuestionOption::getQuestionId, id));
        questionMapper.deleteById(id);
        operationLogService.record("删除题目", "题目ID=" + id);
    }

    /** 按题目 id 批量取选项（含正确答案标记），供内部与试卷模块使用 */
    public Map<Long, List<QuestionDtos.OptionView>> optionsOf(List<Long> questionIds) {
        Map<Long, List<QuestionDtos.OptionView>> map = new HashMap<>();
        if (questionIds == null || questionIds.isEmpty()) {
            return map;
        }
        List<Entities.QuestionOption> options = optionMapper.selectList(
                new LambdaQueryWrapper<Entities.QuestionOption>()
                        .in(Entities.QuestionOption::getQuestionId, questionIds)
                        .orderByAsc(Entities.QuestionOption::getSortNo)
                        .orderByAsc(Entities.QuestionOption::getId));
        for (Entities.QuestionOption o : options) {
            map.computeIfAbsent(o.getQuestionId(), k -> new ArrayList<>())
                    .add(new QuestionDtos.OptionView(o.getId(), o.getOptionText(), o.getIsRight(), o.getSortNo()));
        }
        return map;
    }

    public Map<Long, String> categoryNames() {
        Map<Long, String> map = new HashMap<>();
        categoryMapper.selectList(null).forEach(c -> map.put(c.getId(), c.getCategoryName()));
        return map;
    }

    private void saveOptions(Long questionId, QuestionDtos.SaveQuestionRequest request) {
        List<QuestionDtos.OptionRequest> options = request.getOptions();
        if (options == null || options.isEmpty()) {
            if (request.getQuType() != null && request.getQuType() == 3) {
                options = new ArrayList<>();
                QuestionDtos.OptionRequest right = new QuestionDtos.OptionRequest();
                right.setOptionText("正确");
                right.setIsRight(1);
                QuestionDtos.OptionRequest wrong = new QuestionDtos.OptionRequest();
                wrong.setOptionText("错误");
                wrong.setIsRight(0);
                options.add(right);
                options.add(wrong);
            } else {
                throw new BizException("请至少填写两个选项");
            }
        }
        if (options.size() < 2) {
            throw new BizException("请至少填写两个选项");
        }
        long rightCount = options.stream().filter(o -> o.getIsRight() != null && o.getIsRight() == 1).count();
        if (rightCount == 0) {
            throw new BizException("请至少设置一个正确选项");
        }
        if (request.getQuType() != null && request.getQuType() != 2 && rightCount > 1) {
            throw new BizException("单选题和判断题只能有一个正确选项");
        }
        int sort = 1;
        for (QuestionDtos.OptionRequest item : options) {
            Entities.QuestionOption option = new Entities.QuestionOption();
            option.setQuestionId(questionId);
            option.setOptionText(item.getOptionText());
            option.setIsRight(item.getIsRight() == null ? 0 : item.getIsRight());
            option.setSortNo(sort++);
            optionMapper.insert(option);
        }
    }

    /** 批量导入题库（分类可填 id 或名称，名称不存在时自动创建） */
    @Transactional
    public int importQuestions(List<QuestionDtos.ImportItem> items) {
        if (items == null || items.isEmpty()) {
            throw new BizException("导入内容不能为空");
        }
        if (items.size() > 2000) {
            throw new BizException("单次最多导入 2000 道题");
        }
        Map<String, Long> categoryCache = new HashMap<>();
        int row = 0;
        int created = 0;
        int repaired = 0;
        for (QuestionDtos.ImportItem item : items) {
            row++;
            try {
                int result = saveImported(item, categoryCache);
                if (result == 1) {
                    created++;
                } else if (result == 2) {
                    repaired++;
                }
            } catch (BizException e) {
                throw new BizException("第 " + row + " 题导入失败：" + e.getMessage());
            }
        }
        operationLogService.record("导入题库", "导入 " + created + " 道题，补齐选项 " + repaired
                + " 道（跳过重复 " + (items.size() - created - repaired) + " 道）");
        return created + repaired;
    }

    /**
     * 保存单道导入题。
     *
     * @return 1 新增成功；2 题目已存在但选项不完整，已补齐；0 题目已存在且选项完整，跳过
     */
    private int saveImported(QuestionDtos.ImportItem item, Map<String, Long> categoryCache) {
        if (item == null || !StringUtils.hasText(item.getContent())) {
            throw new BizException("题干不能为空");
        }
        Integer quType = item.getQuType();
        if (quType == null || quType < 1 || quType > 3) {
            throw new BizException("题型只能为 1单选 2多选 3判断");
        }
        Long categoryId = resolveCategoryId(item.getCategoryId(), item.getCategoryName(), categoryCache);
        List<String> optionTexts = item.getOptions();
        if (optionTexts == null || optionTexts.size() < 2) {
            throw new BizException("至少需要两个选项");
        }
        List<QuestionDtos.OptionRequest> options = new ArrayList<>();
        for (String text : optionTexts) {
            if (!StringUtils.hasText(text)) {
                throw new BizException("选项内容不能为空");
            }
            QuestionDtos.OptionRequest option = new QuestionDtos.OptionRequest();
            option.setOptionText(text.trim());
            option.setIsRight(0);
            options.add(option);
        }
        if (StringUtils.hasText(item.getAnswer())) {
            String letters = item.getAnswer().replaceAll("[^A-Za-z]", "").toUpperCase();
            if (letters.isEmpty()) {
                throw new BizException("答案格式不正确，请填写选项字母，如 A 或 AB");
            }
            for (int i = 0; i < options.size(); i++) {
                boolean right = i < LETTERS.length() && letters.indexOf(LETTERS.charAt(i)) >= 0;
                options.get(i).setIsRight(right ? 1 : 0);
            }
        }
        long rightCount = options.stream()
                .filter(o -> o.getIsRight() != null && o.getIsRight() == 1).count();
        if (rightCount == 0) {
            throw new BizException("请至少设置一个正确选项");
        }
        if (quType != 2 && rightCount > 1) {
            throw new BizException("单选题和判断题只能有一个正确选项");
        }
        QuestionDtos.SaveQuestionRequest request = new QuestionDtos.SaveQuestionRequest();
        request.setCategoryId(categoryId);
        request.setQuType(quType);
        request.setContent(item.getContent().trim());
        request.setAnalysis(item.getAnalysis());
        request.setDifficulty(item.getDifficulty());
        request.setTags(item.getTags());
        request.setOptions(options);
        Long duplicate = questionMapper.selectCount(new LambdaQueryWrapper<Entities.Question>()
                .eq(Entities.Question::getCategoryId, categoryId)
                .eq(Entities.Question::getQuType, quType)
                .eq(Entities.Question::getContent, request.getContent()));
        if (duplicate != null && duplicate > 0) {
            // 题目已存在，检查并补充选项
            Entities.Question exists = questionMapper.selectOne(new LambdaQueryWrapper<Entities.Question>()
                    .eq(Entities.Question::getCategoryId, categoryId)
                    .eq(Entities.Question::getQuType, quType)
                    .eq(Entities.Question::getContent, request.getContent())
                    .last("limit 1"));
            if (exists != null) {
                Long optCount = optionMapper.selectCount(new LambdaQueryWrapper<Entities.QuestionOption>()
                        .eq(Entities.QuestionOption::getQuestionId, exists.getId()));
                if (optCount == null || optCount < options.size()) {
                    // 选项缺失或数量不对，重新保存选项
                    optionMapper.delete(new LambdaQueryWrapper<Entities.QuestionOption>()
                            .eq(Entities.QuestionOption::getQuestionId, exists.getId()));
                    saveOptions(exists.getId(), request);
                    log.info("题目ID={} 选项不完整（原{}个，现{}个），已重新保存", exists.getId(), optCount, options.size());
                    return 2;
                }
            }
            return 0;
        }
        create(request);
        return 1;
    }

    /** 题库练习：随机抽取指定分类的题目 */
    public List<QuestionDtos.PracticeQuestion> startPractice(Long userId, Long categoryId, int count) {
        List<Entities.Question> picked = randomQuestions(categoryId, count);
        if (picked.isEmpty()) {
            return List.of();
        }
        List<Long> ids = picked.stream().map(Entities.Question::getId).toList();
        Map<Long, List<QuestionDtos.OptionView>> optionsMap = optionsOf(ids);
        Map<Long, String> categoryNames = categoryNames();
        List<QuestionDtos.PracticeQuestion> questions = new ArrayList<>();
        for (int i = 0; i < picked.size(); i++) {
            Entities.Question q = picked.get(i);
            List<QuestionDtos.OptionView> opts = optionsMap.getOrDefault(q.getId(), List.of());
            // 隐藏正确答案
            List<QuestionDtos.OptionView> hiddenOpts = opts.stream()
                    .map(o -> new QuestionDtos.OptionView(o.id(), o.optionText(), null, o.sortNo()))
                    .toList();
            questions.add(new QuestionDtos.PracticeQuestion(
                    q.getId(), q.getQuType(), q.getContent(),
                    categoryNames.get(q.getCategoryId()), hiddenOpts,
                    i + 1, picked.size()));
        }
        return questions;
    }

    /** 检查单题答案：即时返回对错和解析 */
    public QuestionDtos.PracticeCheckResult checkPracticeAnswer(Long userId, QuestionDtos.PracticeCheckRequest request) {
        Entities.Question q = questionMapper.selectById(request.getQuestionId());
        if (q == null) {
            throw new BizException("题目不存在");
        }
        List<QuestionDtos.OptionView> allOptions = optionsOf(List.of(q.getId())).getOrDefault(q.getId(), List.of());
        if (allOptions.isEmpty()) {
            throw new BizException("题目选项缺失");
        }

        // 计算正确答案
        String rightLetters = LETTERS.substring(0, allOptions.size());
        StringBuilder rightBuilder = new StringBuilder();
        for (int i = 0; i < allOptions.size(); i++) {
            if (allOptions.get(i).isRight() != null && allOptions.get(i).isRight() == 1) {
                rightBuilder.append(rightLetters.charAt(i));
            }
        }
        String rightAnswer = rightBuilder.toString();

        // 判断用户答案
        String userAnswer = request.getAnswerText().replaceAll("[^A-Za-z]", "").toUpperCase();
        boolean isCorrect = userAnswer.equals(rightAnswer);

        // 记录错题
        if (!isCorrect) {
            markWrong(userId, q.getId());
        }

        return new QuestionDtos.PracticeCheckResult(
                q.getId(), isCorrect, rightAnswer, q.getAnalysis(), allOptions);
    }

    private void markWrong(Long userId, Long questionId) {
        Entities.WrongBook book = wrongBookMapper.selectOne(new LambdaQueryWrapper<Entities.WrongBook>()
                .eq(Entities.WrongBook::getUserId, userId)
                .eq(Entities.WrongBook::getQuestionId, questionId)
                .last("limit 1"));
        if (book == null) {
            book = new Entities.WrongBook();
            book.setUserId(userId);
            book.setQuestionId(questionId);
            book.setWrongTimes(1);
            book.setLastWrongAt(java.time.LocalDateTime.now());
            wrongBookMapper.insert(book);
        } else {
            book.setWrongTimes((book.getWrongTimes() == null ? 0 : book.getWrongTimes()) + 1);
            book.setLastWrongAt(java.time.LocalDateTime.now());
            wrongBookMapper.updateById(book);
        }
    }

    private Integer normalizeDifficulty(Integer difficulty) {
        if (difficulty == null || difficulty < 1 || difficulty > 3) {
            return 2;
        }
        return difficulty;
    }

    private Long resolveCategoryId(Long categoryId, String categoryName, Map<String, Long> cache) {
        if (categoryId != null) {
            if (categoryMapper.selectById(categoryId) == null) {
                throw new BizException("分类不存在：" + categoryId);
            }
            return categoryId;
        }
        if (!StringUtils.hasText(categoryName)) {
            throw new BizException("请填写分类 id 或分类名称");
        }
        String name = categoryName.trim();
        Long cached = cache.get(name);
        if (cached != null) {
            return cached;
        }
        Entities.Category exists = categoryMapper.selectOne(new LambdaQueryWrapper<Entities.Category>()
                .eq(Entities.Category::getCategoryName, name)
                .last("limit 1"));
        if (exists != null) {
            cache.put(name, exists.getId());
            return exists.getId();
        }
        Entities.Category category = new Entities.Category();
        category.setCategoryName(name);
        category.setSortNo(0);
        category.setRemark("题库导入时自动创建");
        categoryMapper.insert(category);
        cache.put(name, category.getId());
        return category.getId();
    }

    /** 随机抽题：按分类过滤后打乱取前 n 条（只抽有选项的题目，避免答题页无选项） */
    public List<Entities.Question> randomQuestions(Long categoryId, int count) {
        LambdaQueryWrapper<Entities.Question> wrapper = new LambdaQueryWrapper<>();
        wrapper.inSql(Entities.Question::getId, "SELECT question_id FROM t_option");
        if (categoryId != null) {
            wrapper.eq(Entities.Question::getCategoryId, categoryId);
        }
        List<Entities.Question> all = new ArrayList<>(questionMapper.selectList(wrapper));
        if (all.isEmpty()) {
            return Collections.emptyList();
        }
        Collections.shuffle(all);
        return all.subList(0, Math.min(count, all.size()));
    }

    /** 从文件导入题库（支持 PDF、Word），指定分类 ID */
    @Transactional
    public int importFromFile(MultipartFile file, Long categoryId) {
        if (file == null || file.isEmpty()) {
            throw new BizException("请选择要上传的文件");
        }
        if (categoryId == null) {
            throw new BizException("请选择题目分类");
        }
        // 验证分类存在
        Entities.Category category = categoryMapper.selectById(categoryId);
        if (category == null) {
            throw new BizException("分类不存在");
        }

        String originalFilename = file.getOriginalFilename();
        if (originalFilename == null) {
            throw new BizException("文件名无效");
        }
        String lowerName = originalFilename.toLowerCase();

        String text;
        try {
            if (lowerName.endsWith(".pdf")) {
                text = extractTextFromPdf(file);
            } else if (lowerName.endsWith(".docx") || lowerName.endsWith(".doc")) {
                text = extractTextFromWord(file);
            } else {
                throw new BizException("仅支持 PDF 和 Word（.docx/.doc）格式");
            }
        } catch (Exception e) {
            throw new BizException("文件解析失败：" + e.getMessage());
        }

        if (!StringUtils.hasText(text)) {
            throw new BizException("文件中未识别到有效内容");
        }
        log.debug("导入文件：{}（{} 字节），提取文本 {} 字", originalFilename, file.getSize(), text.length());

        List<QuestionDtos.ImportItem> items = parseQuestionsFromText(text, categoryId);
        if (items.isEmpty()) {
            throw new BizException("未能从文件中解析出题目，请确认文档包含“单选题/多选题/判断题”分段、A-D 选项以及文末答案（ANSWER KEY）");
        }

        int created = importQuestions(items);
        if (created == 0) {
            throw new BizException("文档中的题目都已存在，未导入新题目");
        }
        return created;
    }

    /** 从 PDF 提取文本 */
    private String extractTextFromPdf(MultipartFile file) throws Exception {
        org.apache.pdfbox.pdmodel.PDDocument document = org.apache.pdfbox.Loader.loadPDF(file.getBytes());
        org.apache.pdfbox.text.PDFTextStripper stripper = new org.apache.pdfbox.text.PDFTextStripper();
        String text = stripper.getText(document);
        document.close();
        return text;
    }

    /** 从 Word 提取文本（含表格单元格，答案速查表通常为表格） */
    private String extractTextFromWord(MultipartFile file) throws Exception {
        String name = file.getOriginalFilename().toLowerCase();
        if (name.endsWith(".docx")) {
            try (org.apache.poi.xwpf.usermodel.XWPFDocument doc =
                    new org.apache.poi.xwpf.usermodel.XWPFDocument(file.getInputStream())) {
                StringBuilder sb = new StringBuilder();
                for (org.apache.poi.xwpf.usermodel.IBodyElement element : doc.getBodyElements()) {
                    if (element instanceof org.apache.poi.xwpf.usermodel.XWPFParagraph paragraph) {
                        sb.append(paragraph.getText()).append('\n');
                    } else if (element instanceof org.apache.poi.xwpf.usermodel.XWPFTable table) {
                        appendTableText(table, sb);
                    }
                }
                return sb.toString();
            }
        } else {
            throw new BizException("暂不支持 .doc 格式，请使用 .docx");
        }
    }

    /** 把表格按行展开为文本，单元格之间用空格分隔 */
    private void appendTableText(org.apache.poi.xwpf.usermodel.XWPFTable table, StringBuilder sb) {
        for (org.apache.poi.xwpf.usermodel.XWPFTableRow row : table.getRows()) {
            StringBuilder line = new StringBuilder();
            for (org.apache.poi.xwpf.usermodel.XWPFTableCell cell : row.getTableCells()) {
                String text = cell.getText();
                if (text != null && !text.isBlank()) {
                    line.append(text.replace('\n', ' ').trim()).append(' ');
                }
            }
            String value = line.toString().trim();
            if (!value.isEmpty()) {
                sb.append(value).append('\n');
            }
        }
    }

    /** 从文本中解析题目列表（支持“题目正文 + 文末答案速查表”的常见题库文档） */
    private List<QuestionDtos.ImportItem> parseQuestionsFromText(String text, Long categoryId) {
        String body = text.replace("\r\n", "\n").replace('\r', '\n').replace('\u3000', ' ');
        String answerPart = "";
        int answerIndex = indexOfAnswerSection(body);
        if (answerIndex > 0) {
            answerPart = body.substring(answerIndex);
            body = body.substring(0, answerIndex);
        }

        Map<Integer, String> singleAnswers = new LinkedHashMap<>();
        Map<Integer, String> multiAnswers = new LinkedHashMap<>();
        Map<Integer, String> judgeAnswers = new LinkedHashMap<>();
        parseAnswerKey(answerPart, singleAnswers, multiAnswers, judgeAnswers);

        List<ParsedQuestion> parsed = parseQuestionBody(body);
        List<QuestionDtos.ImportItem> items = new ArrayList<>();
        for (ParsedQuestion pq : parsed) {
            QuestionDtos.ImportItem item = toImportItem(pq, singleAnswers, multiAnswers, judgeAnswers, categoryId);
            if (item != null) {
                items.add(item);
            }
        }
        log.debug("题库文件解析：正文 {} 字，识别题目 {} 道，有效导入项 {} 道，答案区 {} 字",
                body.length(), parsed.size(), items.size(), answerPart.length());
        return items;
    }

    /** 定位答案区（ANSWER KEY / 参考答案 / 答案速查），按整行匹配避免误伤正文描述 */
    private int indexOfAnswerSection(String text) {
        int offset = 0;
        for (String rawLine : text.split("\n", -1)) {
            String line = rawLine.trim();
            String upper = line.toUpperCase();
            boolean hit = upper.contains("ANSWER KEY")
                    || line.contains("参考答案与评分说明")
                    || line.contains("答案速查")
                    || line.contains("标准答案")
                    || (line.startsWith("参考答案") && line.length() <= 12);
            if (hit) {
                return offset;
            }
            offset += rawLine.length() + 1;
        }
        return -1;
    }

    /** 解析答案速查表：按题型分段，题干编号对应答案 */
    private void parseAnswerKey(String answerPart, Map<Integer, String> singleAnswers,
                                Map<Integer, String> multiAnswers, Map<Integer, String> judgeAnswers) {
        if (!StringUtils.hasText(answerPart)) {
            return;
        }
        Map<Integer, String> target = singleAnswers;
        for (String rawLine : answerPart.split("\n")) {
            String line = rawLine.trim();
            if (line.isEmpty()) {
                continue;
            }
            if (line.contains("单选")) {
                target = singleAnswers;
                continue;
            }
            if (line.contains("多选")) {
                target = multiAnswers;
                continue;
            }
            if (line.contains("判断")) {
                target = judgeAnswers;
                continue;
            }
            if (line.contains("简答")) {
                target = null;
                continue;
            }
            Matcher answerMatcher = ANSWER_KEY_LINE.matcher(line);
            if (answerMatcher.matches() && target != null) {
                int no = Integer.parseInt(answerMatcher.group(1));
                String value = answerMatcher.group(2).trim();
                target.put(no, value);
                continue;
            }
            // 表格中一行可能排列多组答案，如“01 C 02 A 03 D”
            if (target != null) {
                Matcher pairMatcher = ANSWER_KEY_PAIR.matcher(line);
                while (pairMatcher.find()) {
                    target.put(Integer.parseInt(pairMatcher.group(1)), pairMatcher.group(2).trim());
                }
            }
        }
    }

    /** 解析题目区：按题型分段，收集题干与选项 */
    private List<ParsedQuestion> parseQuestionBody(String body) {
        List<ParsedQuestion> parsed = new ArrayList<>();
        int quType = 0;
        ParsedQuestion current = null;
        for (String rawLine : body.split("\n")) {
            String line = rawLine.trim();
            if (line.isEmpty() || isNoiseLine(line)) {
                continue;
            }
            int sectionType = sectionTypeOf(line);
            if (sectionType > 0) {
                quType = sectionType;
                current = null;
                continue;
            }
            if (quType == 0 || quType > 3) {
                continue;
            }
            Matcher optionMatcher = OPTION_LINE.matcher(line);
            List<String> inlineOptions = splitInlineOptions(line);
            if (!inlineOptions.isEmpty()) {
                if (current != null) {
                    current.options.addAll(inlineOptions);
                }
                continue;
            }
            if (optionMatcher.matches()) {
                if (current != null) {
                    current.options.add(optionMatcher.group(2).trim());
                }
                continue;
            }
            if (current != null && current.inlineAnswer == null) {
                Matcher inlineAnswer = INLINE_ANSWER_LINE.matcher(line);
                if (inlineAnswer.matches()) {
                    current.inlineAnswer = inlineAnswer.group(1).trim();
                    continue;
                }
            }
            Matcher questionMatcher = QUESTION_LINE.matcher(line);
            if (questionMatcher.matches()) {
                current = new ParsedQuestion();
                current.quType = quType;
                current.no = Integer.parseInt(questionMatcher.group(1));
                current.content = new StringBuilder(questionMatcher.group(2).trim());
                parsed.add(current);
                continue;
            }
            if (current != null && current.options.isEmpty()) {
                current.content.append(' ').append(line);
            }
        }
        return parsed;
    }

    /** 将解析结果转换为导入项；缺答案或缺选项的题目跳过，避免整批导入失败 */
    private QuestionDtos.ImportItem toImportItem(ParsedQuestion pq, Map<Integer, String> singleAnswers,
                                                 Map<Integer, String> multiAnswers, Map<Integer, String> judgeAnswers,
                                                 Long categoryId) {
        if (pq.content == null || !StringUtils.hasText(pq.content.toString())) {
            return null;
        }
        QuestionDtos.ImportItem item = new QuestionDtos.ImportItem();
        item.setCategoryId(categoryId);
        item.setQuType(pq.quType);
        item.setContent(pq.content.toString().trim());

        String answer = null;
        if (pq.quType == 1) {
            answer = singleAnswers.get(pq.no);
        } else if (pq.quType == 2) {
            answer = multiAnswers.get(pq.no);
        } else if (pq.quType == 3) {
            answer = judgeAnswers.get(pq.no);
        }
        if (!StringUtils.hasText(answer)) {
            answer = pq.inlineAnswer;
        }
        if (!StringUtils.hasText(answer)) {
            return null;
        }

        if (pq.quType == 3) {
            item.setOptions(List.of("正确", "错误"));
            item.setAnswer(isTrueAnswer(answer) ? "A" : "B");
            return item;
        }
        if (pq.options.size() < 2) {
            return null;
        }
        String letters = answer.replaceAll("[^A-Za-z]", "").toUpperCase();
        if (letters.isEmpty()) {
            return null;
        }
        item.setOptions(pq.options);
        item.setAnswer(letters);
        return item;
    }

    private boolean isTrueAnswer(String answer) {
        String value = answer.trim();
        return "正确".equals(value) || "对".equals(value) || "√".equals(value)
                || "A".equalsIgnoreCase(value) || "T".equalsIgnoreCase(value) || "Y".equalsIgnoreCase(value);
    }

    /** 识别题型分段标题，避免把包含“多选”字样的选项当成标题 */
    private int sectionTypeOf(String line) {
        String value = line.replace(" ", "");
        boolean numbered = value.matches("^[一二三四五六七八九十]+[、.．].*");
        boolean titleOnly = value.matches("^(单项选择|单选|多项选择|多选|判断|简答|问答|计算|选择).{0,30}$");
        if (!numbered && !titleOnly) {
            return 0;
        }
        if (value.contains("多选")) {
            return 2;
        }
        if (value.contains("单项选择") || value.contains("单选")) {
            return 1;
        }
        if (value.contains("判断")) {
            return 3;
        }
        if (value.contains("简答") || value.contains("问答") || value.contains("计算")) {
            return 4;
        }
        return 0;
    }

    /** 过滤页眉页脚、页码等噪声行 */
    private boolean isNoiseLine(String line) {
        if (line.matches("^\\d{1,4}$")) {
            return true;
        }
        if (line.matches("^第\\s*\\d+\\s*页.*$") || line.matches("^\\d+\\s*/\\s*\\d+$")) {
            return true;
        }
        String compact = line.replace(" ", "");
        return compact.contains("POWERINDUSTRY") || compact.contains("SAFETYTRAINING")
                || compact.contains("内部测试资料") || compact.equals("ANSWERKEY");
    }

    /** 拆解同行多个选项，如 A．甲 B．乙 C．丙 D．丁 */
    private List<String> splitInlineOptions(String line) {
        Matcher first = OPTION_LINE.matcher(line);
        if (!first.matches()) {
            return List.of();
        }
        String[] parts = line.split("(?=[A-H][.．、)）])");
        List<String> options = new ArrayList<>();
        for (String part : parts) {
            String value = part.trim();
            if (value.isEmpty()) {
                continue;
            }
            Matcher matcher = OPTION_LINE.matcher(value);
            if (matcher.matches()) {
                options.add(matcher.group(2).trim());
            }
        }
        return options;
    }

    /** 解析过程中的题目中间态 */
    private static class ParsedQuestion {
        private int quType;
        private int no;
        private StringBuilder content = new StringBuilder();
        private final List<String> options = new ArrayList<>();
        private String inlineAnswer;
    }
}
