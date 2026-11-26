package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.common.PageResult;
import com.ks1.exam.domain.entity.Entities;
import com.ks1.exam.dto.QuestionDtos;
import com.ks1.exam.service.QuestionService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * 超级管理端：题库分类、题目与批量导入
 */
@Tag(name = "超级管理-题库")
@RestController
@RequestMapping("/api/v1/super")
@RequiredArgsConstructor
public class AdminQuestionController {

    private final QuestionService questionService;

    @GetMapping("/categories")
    public ApiResult<List<Entities.Category>> categories() {
        return ApiResult.ok(questionService.listCategories());
    }

    @PostMapping("/categories")
    public ApiResult<Long> createCategory(@Valid @RequestBody QuestionDtos.SaveCategoryRequest request) {
        return ApiResult.ok(questionService.saveCategory(null, request));
    }

    @PutMapping("/categories/{id}")
    public ApiResult<Long> updateCategory(@PathVariable Long id,
                                          @Valid @RequestBody QuestionDtos.SaveCategoryRequest request) {
        return ApiResult.ok(questionService.saveCategory(id, request));
    }

    @DeleteMapping("/categories/{id}")
    public ApiResult<Void> deleteCategory(@PathVariable Long id) {
        questionService.deleteCategory(id);
        return ApiResult.ok();
    }

    @GetMapping("/questions")
    public ApiResult<PageResult<QuestionDtos.QuestionView>> questions(
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Integer quType,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "1") long page,
            @RequestParam(defaultValue = "10") long size) {
        return ApiResult.ok(questionService.page(categoryId, quType, keyword, page, size));
    }

    @GetMapping("/questions/{id}")
    public ApiResult<QuestionDtos.QuestionView> question(@PathVariable Long id) {
        return ApiResult.ok(questionService.detail(id));
    }

    @PostMapping("/questions")
    public ApiResult<Long> createQuestion(@Valid @RequestBody QuestionDtos.SaveQuestionRequest request) {
        return ApiResult.ok(questionService.create(request));
    }

    @PutMapping("/questions/{id}")
    public ApiResult<Void> updateQuestion(@PathVariable Long id,
                                          @Valid @RequestBody QuestionDtos.SaveQuestionRequest request) {
        questionService.update(id, request);
        return ApiResult.ok();
    }

    @DeleteMapping("/questions/{id}")
    public ApiResult<Void> deleteQuestion(@PathVariable Long id) {
        questionService.delete(id);
        return ApiResult.ok();
    }

    /** 批量导入题库（JSON 数组） */
    @PostMapping("/questions/import")
    public ApiResult<Integer> importQuestions(@RequestBody List<QuestionDtos.ImportItem> items) {
        return ApiResult.ok(questionService.importQuestions(items));
    }

    /** 上传文件导入题库（支持 PDF、Word） */
    @PostMapping("/questions/import-file")
    public ApiResult<Integer> importFile(
            @RequestParam("file") MultipartFile file,
            @RequestParam("categoryId") Long categoryId) {
        return ApiResult.ok(questionService.importFromFile(file, categoryId));
    }
}
