package com.ks1.exam.common;

/**
 * 当前登录用户
 */
public record LoginUser(Long id, String username, String realName, String roleCode) {

    public boolean isEmployee() {
        return "EMPLOYEE".equals(roleCode);
    }

    /** 管理员和超级管理员均属于管理角色 */
    public boolean isAdmin() {
        return "ADMIN".equals(roleCode) || isSuperAdmin();
    }

    public boolean isSuperAdmin() {
        return "SUPER_ADMIN".equals(roleCode);
    }
}
