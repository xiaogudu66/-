package com.ks1.exam.common;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * 登录态校验 + 管理员权限校验
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {

    private final JwtService jwtService;

    public AuthInterceptor(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }

        String token = request.getHeader("Authorization");
        if (token == null || token.isBlank()) {
            token = request.getHeader("token");
        }
        if (token == null || token.isBlank()) {
            throw new BizException(401, "请先登录");
        }
        if (token.startsWith("Bearer ")) {
            token = token.substring(7);
        }

        LoginUser user = jwtService.parse(token);
        if (user == null) {
            throw new BizException(401, "登录已过期，请重新登录");
        }
        UserContext.set(user);

        String path = request.getRequestURI();
        if (path.startsWith("/api/v1/super") && !user.isSuperAdmin()) {
            throw new BizException(403, "仅超级管理员可访问");
        }
        if (path.startsWith("/api/v1/admin") && !user.isAdmin()) {
            throw new BizException(403, "没有管理权限");
        }
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        UserContext.clear();
    }
}
