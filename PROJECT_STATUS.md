# 雪线失联 · B 模式状态

唯一工作分支为 dev/phase3-t00-6587af1。控制文件以该分支最新提交为准。负责人尚未批准无人值守启动。启用前不得领取任务。

```json
{
  "enabled": false,
  "active": null,
  "last": "T01 首轮实现已提交，F001–F004 等待负责人验收。当前无执行者。"
}
```

T00 核心通过。安卓与 iPhone Safari 真机未测。T01 尚未整体验收。T02 及范围外任务未授权。旧路线图中的 T00 待开发为历史描述，以 ACCEPTANCE_RECORD.md 为准。

运行 node tools/control.mjs 获取下一步。任务依赖与执行状态见 PROJECT_TASKS.md，阻塞原因见 BLOCKERS.md。暂停调度不影响现有独立分支测试。
