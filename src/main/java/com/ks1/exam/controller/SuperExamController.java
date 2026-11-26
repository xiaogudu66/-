package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.dto.ExamDtos;
import com.ks1.exam.service.ExamService;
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

import java.util.List;

/**
 * 超级管理端：考试维护（查看统一走 /api/v1/admin 只读接口）
 */
@Tag(name = "超级管理-考试")
@RestController
@RequestMapping("/api/v1/super/exams")
@RequiredArgsConstructor
public class SuperExamController {

    private final ExamService examService;

    @GetMapping
    public ApiResult<List<ExamDtos.ExamRow>> exams(@RequestParam(required = false) String keyword) {
        return ApiResult.ok(examService.listForAdmin(keyword));
    }

    @PostMapping
    public ApiResult<Long> create(@Valid @RequestBody ExamDtos.SaveExamRequest request) {
        return ApiResult.ok(examService.create(request));
    }

    @PutMapping("/{id}")
    public ApiResult<Void> update(@PathVariable Long id, @Valid @RequestBody ExamDtos.SaveExamRequest request) {
        examService.update(id, request);
        return ApiResult.ok();
    }

    @PostMapping("/{id}/publish")
    public ApiResult<Void> publish(@PathVariable Long id, @RequestParam(defaultValue = "1") Integer published) {
        examService.publish(id, published);
        return ApiResult.ok();
    }

    @DeleteMapping("/{id}")
    public ApiResult<Void> delete(@PathVariable Long id) {
        examService.delete(id);
        return ApiResult.ok();
    }
}
