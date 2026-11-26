package com.ks1.exam.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.ks1.exam.common.BizException;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.domain.mapper.ExamMapper;
import com.ks1.exam.domain.mapper.PaperMapper;
import com.ks1.exam.domain.mapper.PaperQuestionMapper;
import com.ks1.exam.domain.mapper.QuestionMapper;
import com.ks1.exam.dto.PaperDtos;
import com.ks1.exam.dto.QuestionDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 试卷管理：手动选题与随机组卷
 */
@Service
@RequiredArgsConstructor
public class PaperService {

    private final PaperMapper paperMapper;
    private final PaperQuestionMapper paperQuestionMapper;
    private final QuestionMapper questionMapper;
    private final ExamMapper examMapper;
    private final QuestionService questionService;

    public List<PaperDtos.PaperRow> list(String keyword) {
        LambdaQueryWrapper<Entities.Paper> wrapper = new LambdaQueryWrapper<>();
        if (StringUtils.hasText(keyword)) {
            wrapper.like(Entities.Paper::getTitle, keyword.trim());
        }
        wrapper.orderByDesc(Entities.Paper::getId);
        return paperMapper.selectList(wrapper).stream().map(this::toRow).toList();
    }

    public PaperDtos.PaperDetail detail(Long id) {
        Entities.Paper paper = paperMapper.selectById(id);
        if (paper == null) {
            throw new BizException("试卷不存在");
        }
        List<Entities.PaperQuestion> items = paperQuestionMapper.selectList(
                new LambdaQueryWrapper<Entities.PaperQuestion>()
                        .eq(Entities.PaperQuestion::getPaperId, id)
                        .orderByAsc(Entities.PaperQuestion::getSortNo)
                        .orderByAsc(Entities.PaperQuestion::getId));
        List<Long> questionIds = items.stream().map(Entities.PaperQuestion::getQuestionId).toList();
        Map<Long, Entities.Question> questions = new HashMap<>();
        if (!questionIds.isEmpty()) {
            questionMapper.selectBatchIds(questionIds).forEach(q -> questions.put(q.getId(), q));
        }
        Map<Long, List<QuestionDtos.OptionView>> options = questionService.optionsOf(questionIds);

        List<PaperDtos.PaperQuestionView> views = new ArrayList<>();
        for (Entities.PaperQuestion item : items) {
            Entities.Question q = questions.get(item.getQuestionId());
            if (q == null) {
                continue;
            }
            views.add(new PaperDtos.PaperQuestionView(q.getId(), item.getScore(), item.getSortNo(), q.getQuType(),
                    q.getContent(), options.getOrDefault(q.getId(), List.of())));
        }
        return new PaperDtos.PaperDetail(toRow(paper), views);
    }

    @Transactional
    public Long create(PaperDtos.SavePaperRequest request) {
        if (request.getQuestions() == null || request.getQuestions().isEmpty()) {
            throw new BizException("请至少选择一道题目");
        }
        Entities.Paper paper = new Entities.Paper();
        paper.setTitle(request.getTitle());
        paper.setDescription(request.getDescription());
        paper.setStatus(0);
        paper.setQuestionCount(request.getQuestions().size());
        paper.setTotalScore(request.getQuestions().stream()
                .mapToInt(i -> i.getScore() == null ? 0 : i.getScore()).sum());
        paperMapper.insert(paper);
        saveItems(paper.getId(), request.getQuestions());
        return paper.getId();
    }

    @Transactional
    public void update(Long id, PaperDtos.SavePaperRequest request) {
        Entities.Paper exists = paperMapper.selectById(id);
        if (exists == null) {
            throw new BizException("试卷不存在");
        }
        if (request.getQuestions() == null || request.getQuestions().isEmpty()) {
            throw new BizException("请至少选择一道题目");
        }
        Entities.Paper paper = new Entities.Paper();
        paper.setId(id);
        paper.setTitle(request.getTitle());
        paper.setDescription(request.getDescription());
        paper.setQuestionCount(request.getQuestions().size());
        paper.setTotalScore(request.getQuestions().stream()
                .mapToInt(i -> i.getScore() == null ? 0 : i.getScore()).sum());
        paperMapper.updateById(paper);

        paperQuestionMapper.delete(new LambdaQueryWrapper<Entities.PaperQuestion>()
                .eq(Entities.PaperQuestion::getPaperId, id));
        saveItems(id, request.getQuestions());
    }

    @Transactional
    public Long createRandom(PaperDtos.RandomPaperRequest request) {
        int count = request.getCount() == null || request.getCount() < 1 ? 10 : request.getCount();
        int score = request.getScorePerQuestion() == null || request.getScorePerQuestion() < 1
                ? 10 : request.getScorePerQuestion();
        List<Entities.Question> picked = questionService.randomQuestions(request.getCategoryId(), count);
        if (picked.isEmpty()) {
            throw new BizException("题库中没有可用题目，请先录入题目");
        }
        List<PaperDtos.ItemRequest> items = new ArrayList<>();
        for (Entities.Question q : picked) {
            PaperDtos.ItemRequest item = new PaperDtos.ItemRequest();
            item.setQuestionId(q.getId());
            item.setScore(score);
            items.add(item);
        }
        PaperDtos.SavePaperRequest save = new PaperDtos.SavePaperRequest();
        save.setTitle(request.getTitle());
        save.setDescription(request.getDescription());
        save.setQuestions(items);
        return create(save);
    }

    public void changeStatus(Long id, Integer status) {
        Entities.Paper exists = paperMapper.selectById(id);
        if (exists == null) {
            throw new BizException("试卷不存在");
        }
        Entities.Paper paper = new Entities.Paper();
        paper.setId(id);
        paper.setStatus(status == null ? 1 : status);
        paperMapper.updateById(paper);
    }

    @Transactional
    public void delete(Long id) {
        Long used = examMapper.selectCount(new LambdaQueryWrapper<Entities.Exam>()
                .eq(Entities.Exam::getPaperId, id));
        if (used != null && used > 0) {
            throw new BizException("该试卷已被考试使用，不能删除");
        }
        paperQuestionMapper.delete(new LambdaQueryWrapper<Entities.PaperQuestion>()
                .eq(Entities.PaperQuestion::getPaperId, id));
        paperMapper.deleteById(id);
    }

    private void saveItems(Long paperId, List<PaperDtos.ItemRequest> questions) {
        int sort = 1;
        for (PaperDtos.ItemRequest item : questions) {
            Entities.PaperQuestion pq = new Entities.PaperQuestion();
            pq.setPaperId(paperId);
            pq.setQuestionId(item.getQuestionId());
            pq.setScore(item.getScore() == null ? 5 : item.getScore());
            pq.setSortNo(sort++);
            paperQuestionMapper.insert(pq);
        }
    }

    private PaperDtos.PaperRow toRow(Entities.Paper paper) {
        return new PaperDtos.PaperRow(paper.getId(), paper.getTitle(), paper.getDescription(),
                paper.getQuestionCount(), paper.getTotalScore(), paper.getStatus(), paper.getCreatedAt());
    }
}
