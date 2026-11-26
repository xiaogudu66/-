package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.dto.PaperDtos;
import com.ks1.exam.service.PaperService;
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
 * 超级管理端：试卷
 */
@Tag(name = "超级管理-试卷")
@RestController
@RequestMapping("/api/v1/super/papers")
@RequiredArgsConstructor
public class AdminPaperController {

    private final PaperService paperService;

    @GetMapping
    public ApiResult<List<PaperDtos.PaperRow>> list(@RequestParam(required = false) String keyword) {
        return ApiResult.ok(paperService.list(keyword));
    }

    @GetMapping("/{id}")
    public ApiResult<PaperDtos.PaperDetail> detail(@PathVariable Long id) {
        return ApiResult.ok(paperService.detail(id));
    }

    @PostMapping
    public ApiResult<Long> create(@Valid @RequestBody PaperDtos.SavePaperRequest request) {
        return ApiResult.ok(paperService.create(request));
    }

    @PostMapping("/random")
    public ApiResult<Long> createRandom(@Valid @RequestBody PaperDtos.RandomPaperRequest request) {
        return ApiResult.ok(paperService.createRandom(request));
    }

    @PutMapping("/{id}")
    public ApiResult<Void> update(@PathVariable Long id, @Valid @RequestBody PaperDtos.SavePaperRequest request) {
        paperService.update(id, request);
        return ApiResult.ok();
    }

    @PostMapping("/{id}/status")
    public ApiResult<Void> changeStatus(@PathVariable Long id,
                                        @RequestParam(defaultValue = "1") Integer status) {
        paperService.changeStatus(id, status);
        return ApiResult.ok();
    }

    @DeleteMapping("/{id}")
    public ApiResult<Void> delete(@PathVariable Long id) {
        paperService.delete(id);
        return ApiResult.ok();
    }
}
