package com.ks1.exam.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ks1.exam.common.BizException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * 微信小程序登录：code 换 openid、手机号授权换手机号。
 * <p>
 * 开发阶段未配置 AppID/AppSecret 时开启 mock：
 * 小程序端直接传手机号即可登录，便于在微信开发者工具中联调。
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WxService {

    private static final String JSCODE_URL = "https://api.weixin.qq.com/sns/jscode2session";
    private static final String TOKEN_URL = "https://api.weixin.qq.com/cgi-bin/token";
    private static final String PHONE_URL = "https://api.weixin.qq.com/wxa/business/getuserphonenumber";

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .build();

    @Value("${ks1.wx.app-id:}")
    private String appId;
    @Value("${ks1.wx.app-secret:}")
    private String appSecret;
    @Value("${ks1.wx.mock:true}")
    private boolean mock;
    @Value("${ks1.wx.super-admin-phone:}")
    private String superAdminPhone;

    private volatile String accessToken;
    private volatile long accessTokenExpireAt;

    public boolean isMock() {
        return mock;
    }

    public boolean isAppIdConfigured() {
        return StringUtils.hasText(appId) && StringUtils.hasText(appSecret);
    }

    /** 开发者在配置中指定的超级管理员手机号 */
    public String superAdminPhone() {
        return normalizePhone(superAdminPhone);
    }

    /** 小程序 wx.login 的 code 换 openid */
    public String code2OpenId(String code) {
        if (mock) {
            return "mock_" + code;
        }
        if (!isAppIdConfigured()) {
            throw new BizException("微信 AppID / AppSecret 未配置，请在 application.yml 中配置 ks1.wx");
        }
        String url = JSCODE_URL + "?appid=" + enc(appId)
                + "&secret=" + enc(appSecret)
                + "&js_code=" + enc(code)
                + "&grant_type=authorization_code";
        JsonNode node = get(url);
        if (node.hasNonNull("errcode") && node.get("errcode").asInt() != 0) {
            throw new BizException("微信登录失败：" + node.path("errmsg").asText("未知错误"));
        }
        String openid = node.path("openid").asText("");
        if (!StringUtils.hasText(openid)) {
            throw new BizException("微信登录失败：未获取到 openid");
        }
        return openid;
    }

    /** 手机号授权 code 换手机号 */
    public String getPhone(String phoneCode) {
        if (mock && !isAppIdConfigured()) {
            throw new BizException("开发模式下请直接填写手机号登录");
        }
        String token = accessToken();
        String body = "{\"code\":\"" + phoneCode.replace("\"", "") + "\"}";
        JsonNode node = post(PHONE_URL + "?access_token=" + enc(token), body);
        if (node.hasNonNull("errcode") && node.get("errcode").asInt() != 0) {
            throw new BizException("手机号授权失败：" + node.path("errmsg").asText("未知错误"));
        }
        JsonNode info = node.path("phone_info");
        String phone = info.path("purePhoneNumber").asText("");
        if (!StringUtils.hasText(phone)) {
            phone = info.path("phoneNumber").asText("");
        }
        if (!StringUtils.hasText(phone)) {
            throw new BizException("手机号授权失败：未获取到手机号");
        }
        return normalizePhone(phone);
    }

    private String accessToken() {
        long now = System.currentTimeMillis();
        if (StringUtils.hasText(accessToken) && now < accessTokenExpireAt) {
            return accessToken;
        }
        if (!isAppIdConfigured()) {
            throw new BizException("微信 AppID / AppSecret 未配置");
        }
        JsonNode node = get(TOKEN_URL + "?grant_type=client_credential&appid=" + enc(appId)
                + "&secret=" + enc(appSecret));
        if (node.hasNonNull("errcode") && node.get("errcode").asInt() != 0) {
            throw new BizException("获取微信 access_token 失败：" + node.path("errmsg").asText("未知错误"));
        }
        accessToken = node.path("access_token").asText("");
        long expires = node.path("expires_in").asLong(7200);
        accessTokenExpireAt = now + Math.max(60, expires - 300) * 1000;
        return accessToken;
    }

    private JsonNode get(String url) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .GET()
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            return objectMapper.readTree(response.body());
        } catch (Exception e) {
            log.warn("调用微信接口失败：{}", e.getMessage());
            throw new BizException("调用微信接口失败，请稍后重试");
        }
    }

    private JsonNode post(String url, String json) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(10))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            return objectMapper.readTree(response.body());
        } catch (Exception e) {
            log.warn("调用微信接口失败：{}", e.getMessage());
            throw new BizException("调用微信接口失败，请稍后重试");
        }
    }

    private String enc(String value) {
        return URLEncoder.encode(value == null ? "" : value, StandardCharsets.UTF_8);
    }

    private String normalizePhone(String value) {
        if (!StringUtils.hasText(value)) {
            return null;
        }
        String phone = value.replaceAll("[^0-9]", "");
        return phone.length() == 11 ? phone : null;
    }
}
