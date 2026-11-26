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
import com.ks1.exam.dto.QuestionDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 题库分类、题目与选项
 */
@Service
@RequiredArgsConstructor
public class QuestionService {

    private static final String LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    private final CategoryMapper categoryMapper;
    private final QuestionMapper questionMapper;
    private final QuestionOptionMapper optionMapper;
    private final PaperQuestionMapper paperQuestionMapper;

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
                        options.getOrDefault(q.getId(), List.of()), q.getUpdatedAt()))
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
                q.getUpdatedAt());
    }

    @Transactional
    public Long create(QuestionDtos.SaveQuestionRequest request) {
        Entities.Question question = new Entities.Question();
        question.setCategoryId(request.getCategoryId());
        question.setQuType(request.getQuType());
        question.setContent(request.getContent());
        question.setAnalysis(request.getAnalysis());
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
        for (QuestionDtos.ImportItem item : items) {
            row++;
            try {
                saveImported(item, categoryCache);
            } catch (BizException e) {
                throw new BizException("第 " + row + " 题导入失败：" + e.getMessage());
            }
        }
        return items.size();
    }

    private void saveImported(QuestionDtos.ImportItem item, Map<String, Long> categoryCache) {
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
        request.setOptions(options);
        create(request);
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

    /** 随机抽题：按分类过滤后打乱取前 n 条 */
    public List<Entities.Question> randomQuestions(Long categoryId, int count) {
        LambdaQueryWrapper<Entities.Question> wrapper = new LambdaQueryWrapper<>();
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

        List<QuestionDtos.ImportItem> items = parseQuestionsFromText(text, categoryId);
        if (items.isEmpty()) {
            throw new BizException("未能从文件中解析出题目，请检查文件格式");
        }

        return importQuestions(items);
    }

    /** 从 PDF 提取文本 */
    private String extractTextFromPdf(MultipartFile file) throws Exception {
        org.apache.pdfbox.pdmodel.PDDocument document = org.apache.pdfbox.Loader.loadPDF(file.getBytes());
        org.apache.pdfbox.text.PDFTextStripper stripper = new org.apache.pdfbox.text.PDFTextStripper();
        String text = stripper.getText(document);
        document.close();
        return text;
    }

    /** 从 Word 提取文本 */
    private String extractTextFromWord(MultipartFile file) throws Exception {
        String name = file.getOriginalFilename().toLowerCase();
        if (name.endsWith(".docx")) {
            try (org.apache.poi.xwpf.usermodel.XWPFDocument doc =
                    new org.apache.poi.xwpf.usermodel.XWPFDocument(file.getInputStream())) {
                StringBuilder sb = new StringBuilder();
                doc.getParagraphs().forEach(p -> sb.append(p.getText()).append("\n"));
                return sb.toString();
            }
        } else {
            throw new BizException("暂不支持 .doc 格式，请使用 .docx");
        }
    }

    /** 从文本中解析题目列表 */
    private List<QuestionDtos.ImportItem> parseQuestionsFromText(String text, Long categoryId) {
        List<QuestionDtos.ImportItem> items = new ArrayList<>();
        // 简单规则：按空行或题号分割
        String[] blocks = text.split("\\n\\s*\\n|(?=\\d+[\\.、])");
        for (String block : blocks) {
            block = block.trim();
            if (block.length() < 5) continue;

            QuestionDtos.ImportItem item = new QuestionDtos.ImportItem();
            item.setCategoryId(categoryId);

            // 尝试提取题干（去掉题号）
            String content = block.replaceAll("^\\d+[\\.、]\\s*", "").trim();
            // 找答案行
            Pattern answerPattern = Pattern.compile("(?:答案|正确答案)[：:]\\s*([A-D]+)", Pattern.CASE_INSENSITIVE);
            Matcher answerMatcher = answerPattern.matcher(content);
            if (answerMatcher.find()) {
                item.setAnswer(answerMatcher.group(1).toUpperCase());
                content = content.substring(0, answerMatcher.start()).trim();
            }

            // 找选项 A/B/C/D
            List<String> options = new ArrayList<>();
            Pattern optionPattern = Pattern.compile("^[A-D][\\.、)）]\\s*(.+)$", Pattern.MULTILINE);
            Matcher optionMatcher = optionPattern.matcher(content);
            while (optionMatcher.find()) {
                options.add(optionMatcher.group(1).trim());
            }

            if (!options.isEmpty()) {
                // 去掉选项后的内容作为题干
                int firstOptionStart = content.indexOf(options.get(0));
                if (firstOptionStart > 0) {
                    item.setContent(content.substring(0, firstOptionStart).trim());
                } else {
                    item.setContent(content);
                }
                item.setOptions(options);
            } else {
                // 没有选项则跳过
                continue;
            }

            // 判断题特殊处理
            if (options.size() == 2 && (options.contains("正确") || options.contains("错误"))) {
                item.setQuType(3);
            } else if (item.getAnswer() != null && item.getAnswer().length() > 1) {
                item.setQuType(2); // 多选
            } else {
                item.setQuType(1); // 单选
            }

            items.add(item);
        }
        return items;
    }
}
