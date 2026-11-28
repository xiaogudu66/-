package com.ks1.exam.controller;

import com.ks1.exam.common.ApiResult;
import com.ks1.exam.common.UserContext;
import com.ks1.exam.dto.ExamDtos;
import com.ks1.exam.dto.StatDtos;
import com.ks1.exam.service.FavoriteService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 学员端：收藏夹与收藏专项练习
 */
@Tag(name = "学员-收藏夹")
@RestController
@RequestMapping("/api/v1/student/favorites")
@RequiredArgsConstructor
public class StudentFavoriteController {

    private final FavoriteService favoriteService;

    @GetMapping
    public ApiResult<List<StatDtos.FavoriteRow>> list() {
        return ApiResult.ok(favoriteService.list(UserContext.userId()));
    }

    @GetMapping("/count")
    public ApiResult<Long> count() {
        return ApiResult.ok(favoriteService.count(UserContext.userId()));
    }

    @PostMapping("/{questionId}")
    public ApiResult<Void> add(@PathVariable Long questionId) {
        favoriteService.add(UserContext.userId(), questionId);
        return ApiResult.ok();
    }

    @DeleteMapping("/{questionId}")
    public ApiResult<Void> remove(@PathVariable Long questionId) {
        favoriteService.remove(UserContext.userId(), questionId);
        return ApiResult.ok();
    }

    /** 收藏专项练习：随机抽题，不返回答案 */
    @GetMapping("/practice")
    public ApiResult<List<StatDtos.WrongPracticeQuestion>> practice(
            @RequestParam(defaultValue = "20") Integer count) {
        return ApiResult.ok(favoriteService.practice(UserContext.userId(), count));
    }

    /** 收藏练习交卷：返回标准答案、解析，答错自动归集错题本 */
    @PostMapping("/practice/check")
    public ApiResult<StatDtos.WrongCheckResult> check(@RequestBody ExamDtos.SubmitRequest request) {
        return ApiResult.ok(favoriteService.check(UserContext.userId(), request));
    }
}
