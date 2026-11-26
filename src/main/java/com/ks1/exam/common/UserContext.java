package com.ks1.exam.common;

/**
 * 登录用户上下文（请求级）
 */
public class UserContext {

    private static final ThreadLocal<LoginUser> HOLDER = new ThreadLocal<>();

    public static void set(LoginUser user) {
        HOLDER.set(user);
    }

    public static LoginUser get() {
        return HOLDER.get();
    }

    public static LoginUser require() {
        LoginUser user = HOLDER.get();
        if (user == null) {
            throw new BizException(401, "请先登录");
        }
        return user;
    }

    public static Long userId() {
        return require().id();
    }

    public static void clear() {
        HOLDER.remove();
    }
}
