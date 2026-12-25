package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type localMock func(*http.Request) (*http.Response, error)

func (f localMock) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestHelp(t *testing.T) {
	calls := 0
	a := &adapter{host: "127.0.0.1:5011", token: "test-session", busy: make(chan struct{}, 1)}
	a.client = &http.Client{Transport: localMock(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.URL.String() != endpoint || r.Header.Get("Authorization") != "Bearer test-value" {
			t.Fatal("outbound request")
		}
		var v map[string]any
		if json.NewDecoder(r.Body).Decode(&v) != nil || v["store"] != false || v["model"] != model || v["max_output_tokens"] != 600.0 {
			t.Fatal("settings")
		}
		if calls == 1 && v["input"] != "What is E4?" {
			t.Fatal("context was not opted in")
		}
		code := 200
		body := `{"status":"completed","output":[{"type":"reasoning"},{"type":"message","content":[{"type":"output_text","text":"Four events."}]}]}`
		if calls == 2 {
			code = 429
			body = "test-value"
		}
		return &http.Response{StatusCode: code, Body: io.NopCloser(strings.NewReader(body))}, nil
	})}
	send := func(path, body, host, origin string, key bool) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", "http://"+host+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		if key {
			req.Header.Set("X-Quantumfied", a.token)
		}
		req.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		a.ServeHTTP(w, req)
		if strings.Contains(w.Body.String(), "test-value") {
			t.Fatal("key leaked")
		}
		return w
	}
	norm := func(path, body string) *httptest.ResponseRecorder {
		return send(path, body, a.host, "http://"+a.host, true)
	}
	valid := `{"question":"What is E4?"}`
	if norm("/ask", valid).Code != 409 {
		t.Fatal("missing key")
	}
	a.key = "test-value"
	if norm("/status", "{}").Code != 200 || norm("/files", valid).Code != 404 {
		t.Fatal("endpoint")
	}
	if send("/ask", valid, a.host, "https://invalid.example", true).Code != 403 || send("/ask", valid, "untrusted.example", "http://"+a.host, true).Code != 403 || send("/ask", valid, a.host, "http://"+a.host, false).Code != 403 {
		t.Fatal("cross origin")
	}
	if norm("/ask", `{"question":"sk-example"}`).Code != 400 || norm("/ask", "{}").Code != 400 || norm("/ask", `{"question":"Hi","url":"elsewhere"}`).Code != 400 || calls != 0 {
		t.Fatal("validation")
	}
	if w := norm("/ask", valid); w.Code != 200 || !strings.Contains(w.Body.String(), "Four events.") {
		t.Fatal("answer")
	}
	if norm("/ask", `{"question":"Why?","context":"E4"}`).Code != 502 || calls != 2 {
		t.Fatal("quota")
	}
	w := httptest.NewRecorder()
	a.ServeHTTP(w, httptest.NewRequest("GET", "http://"+a.host+"/", nil))
	if w.Code != 200 || strings.Contains(w.Body.String(), "test-value") || !strings.Contains(w.Body.String(), "window.QF_SESSION='test-session'") {
		t.Fatal("html")
	}
}
