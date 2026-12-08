# Interactive Maps for GTA 6

[English](README.md) · [Русский](README.ru.md) · [Español](README.es.md) · **中文**

《侠盗猎车手 VI》莱昂尼达州的非官方粉丝地图：独特武器、收藏卡牌、按章节划分的可错过内容、秘密和动物，并可规划和勾选路线。纯静态网站，无需服务器和构建。

> **非官方粉丝项目。** 与 Rockstar Games 和 Take-Two Interactive 无关，也未经其认可。Grand Theft Auto 及相关名称是 Take-Two Interactive 的商标。地图图片属于 Rockstar Games，**不包含**在本仓库中：应用加载 Rockstar 官网托管的预览图，或你本地的官方地图副本。

## 功能

- **图层：** 独特武器、可错过内容（第 1–5 章）、卡牌、收集品、秘密与彩蛋、动物、独特载具，各自显示进度。
- **章节：** 选择你所在的章节；“只看本章可获得的”隐藏其余内容，剧透模式会模糊或隐藏后续章节的标记。
- **不可回头点提醒**，并列出尚未收集的可错过内容及期限。
- **标记详情：** 带链接的来源、确认状态、章节范围、是否可错过、位置精度，以及“已收集”“在这里找到”“这里没有”“加入路线”按钮和游戏内精确坐标输入框。
- **路线：** 按章节和县推荐的路线以及自定义路线，从你选择的起点用最近邻 + 2-opt + Or-opt 计算顺序；可选汽车、船或直升机。
- **状态保存在网址中、四种界面语言、PWA**，以及带悬浮模式的 Windows 应用（始终置顶、不透明度、点击穿透、快捷键 Alt+Shift+M / Alt+Shift+C）。

## 局限

位置是**大致的**：标记根据描述放在官方地图上对应的区域，直到有人在游戏中核实。没有从 MapGenie、GTABase、GTABoss 等地图网站复制数据；信息来自公开攻略，用我们自己的话转述，并附上每个来源的链接。

## 本地运行

```bash
python -I tools/serve.py 8137
```

高清地图：请自行从 <https://www.rockstargames.com/VI/media> 下载官方地图，然后运行 `python -I tools/make_tiles.py 地图路径.jpg`。瓦片保存在 git 忽略的 `map-local/` 中。

## 性能

Canvas 绘制、按缩放级别聚合、空间网格裁剪、虚拟化长列表、按需加载。预算：10,000 个标记时 95 百分位帧时间低于 16.7 毫秒；实测 1.1 毫秒（10,000）和 1.4 毫秒（20,000），见 `tools/perf.html#auto`。

## 许可

代码采用 MIT；我们自己撰写的标记文字采用 CC BY 4.0。地图图片、名称和商标归其所有者所有。

默认底图为游戏内地图：**GTA VI Map Tiles (CC BY 4.0) — https://map.gtadb.org**，未作修改，副本位于 [WartBan/gta6-map-tiles](https://github.com/WartBan/gta6-map-tiles)（`gtadb/day/`）。带区名的 Rockstar 海报仍可在设置中选择（“底图”）。

标记位置：大部分来自开放数据 **Open GTA 6 Map（fbritoferreira），CC BY 4.0** — https://github.com/fbritoferreira/gta6；建筑级位置来自 **GTA VI Landmarks Data（CC BY 4.0）— https://map.gtadb.org**。每张卡片都链接到具体来源条目。
