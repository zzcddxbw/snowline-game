# 授权队列

负责人仅授权下列四项。授权允许范围内开发，验收权留给负责人。以下顺序固定，禁止从路线图自动扩大授权。REVIEW 表示已有实现和通过的首轮 CI，等待验收。READY 仅用于有明确差异需要修复的项目。RUNNING 已领取，BLOCKED 已暂停，ACCEPTED 已验收。

```json
[
  {"id":"F001","after":"T00","authorized":true,"state":"REVIEW","source":"V55 1000230227.mp4 9.5–14.5s","scope":"启动、加载、日历和圆镜首页","hold":"Q001"},
  {"id":"F002","after":"F001","authorized":true,"state":"REVIEW","source":"V2 2026-12-21 17-56-19.mp4 0、19–21s","scope":"章节背景、锁定和灰态展示","hold":"Q002"},
  {"id":"F003","after":"F002","authorized":true,"state":"REVIEW","source":"V2 2026-12-21 17-56-19.mp4 3–18、21–40s","scope":"掉落、敌人分页和纵向滚动","hold":"Q002"},
  {"id":"F004","after":"F003","authorized":true,"state":"REVIEW","source":"V2 2026-12-21 17-56-19.mp4 47–49s","scope":"设置弹窗和双滑杆界面","hold":"Q003"}
]
```

验收依次核对启动各状态与首页入口、预览不改变实际关卡、四章切页滚动与关闭、双滑杆互不遮挡且不改存档。所有任务还须通过统一回归及录像对照。Q008 全局隔离。
