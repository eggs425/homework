# CUBE DEMO 01 · 可拖拽上传模型的三维立方体 Demo

一个不依赖后端、纯前端的三维模型展示 Demo：

- **默认场景**是一颗实时渲染的 PBR 立方体，带金属面板纹理、发光棱边、阴影与轨道展台。
- **移动鼠标**即可让镜头围绕物体转动。
- **把 3D 文件拖进页面**，就能替换立方体并自动居中、缩放、适配镜头。
- 所有文件都在浏览器本地解析，**不会上传到任何服务器**。

![页面预览](preview.png)

## 快速打开

任选一种方式：

1. 直接双击 `index.html`（或 `follow.html`、`start.bat`）。
2. 在当前目录启动本地静态服务器：

   ```powershell
   python -m http.server 8080
   ```

   然后访问 `http://localhost:8080/`。

需要支持 WebGL 的现代浏览器（Edge / Chrome / Firefox / Safari 的较新版本）。页面只加载本仓库 `vendor/three/` 里的本地脚本，**不依赖任何外网 CDN**。

## 操作方式

| 操作 | 效果 |
| --- | --- |
| **移动鼠标（不需要按键）** | 视角跟随指针：水平环绕约 ±33°，俯仰约 ±11°，带缓动 |
| 按住左键拖动 | 自由环绕 360°，上下调整俯仰 |
| 鼠标滚轮 | 推拉镜头 |
| 单指拖动 / 双指捏合（触屏） | 环绕模型 / 缩放镜头 |
| 双击画面 / `R` | 平滑回到初始视角 |
| `A` / 空格 | 开关自动旋转（默认开启，速度很慢） |
| 方向键 | 以固定步长微调方位 / 俯仰 |
| `+` / `-` | 拉近 / 拉远 |
| `F` | 进入 / 退出全屏 |
| 底部按钮 | 自动旋转、重置视角、全屏沉浸 |
| 侧栏「恢复立方体」 | 移除上传的模型，回到默认立方体 |

右侧面板会实时显示当前模型名称、三角面数、顶点数与格式；旧版 HUD 的方位 / 俯仰 / 视距信息在宽屏（高度足够时）显示在下方。

## 拖拽上传（核心功能）

把文件从系统文件管理器拖进页面任意位置即可：

- 拖入时会出现全屏虚线提示框；松开后自动解析并替换当前模型。
- 也可以**点击右侧「拖入 3D 文件」卡片**，或把焦点移到卡片后按 Enter / 空格，使用文件选择器（作为拖拽的补充方式）。
- 一次可以拖入多个文件，页面会自动挑选主模型并读取同批次的附属文件。

支持的主格式：

| 格式 | 说明 |
| --- | --- |
| `.fbx` | 二进制 / ASCII FBX（Three.js FBXLoader）；内嵌贴图可直接读取 |
| `.glb` | 单文件 glTF 2.0 二进制 |
| `.gltf` | glTF 2.0 JSON；可同时拖入 `.bin` 与贴图 |
| `.obj` | Wavefront OBJ；可同时拖入 `.mtl` 与贴图 |

附属文件支持 `.bin`、`.mtl`、`.png`、`.jpg` / `.jpeg`、`.webp`。资源按文件名与相对路径匹配，所以无论是一起拖入还是单独拖入，只要同批次即可。

载入后会自动：

1. 把模型居中并缩放到适合展台的尺寸（最长边约 4.6 个场景单位）。
2. 把底部对齐到轨道展台的平面。
3. 计算三角面数、顶点数与包围球，并重新设置相机距离与视角。
4. 让模型投射 / 接收实时阴影；若模型自带动画（glTF / FBX 的第一个动画片段），会循环播放。
5. 更新左侧数据与「当前模型」栏，并显示成功 Toast。

仓库里的 `samples/` 提供了一组小型示例文件，可以直接拖入页面体验：

- `sample.obj` + `sample.mtl` + `checker.png`（测试 OBJ、MTL 与外部贴图）
- `sample.gltf` + `sample.bin`（测试 glTF 与外部缓冲）
- `sample.glb`（测试单文件 GLB）
- 旧版源文件 `20261215000304_0b008e10.fbx` 也仍然可用于测试 FBX 加载（本地文件，默认不会提交到 Git）

格式限制：

- 使用 **Draco / KTX2 压缩**的 glTF 无法直接加载（页面未内置对应解码器），会给出错误提示。
- 不支持直接拖入文件夹；请把主文件与资源文件一起选中拖入。
- 超大模型受浏览器内存与显卡性能限制；页面已对相机、阴影做自适应处理。
- 解析失败时不会破坏当前场景：保留原来的立方体或上一个模型，并显示错误原因。

## 实现说明

- **引擎**：本地化的 Three.js **r147**（`vendor/three/three.min.js`），使用 WebGLRenderer。
- **默认立方体**：`RoundedBoxGeometry` 圆角立方体 + `MeshPhysicalMaterial`（金属度 / 粗糙度 / clearcoat）+ 程序化 Canvas 纹理（网格、面板边框、琥珀色角标、中心菱形徽记），外加 12 条发光棱边（细长盒子 + additive 光晕）。
- **环境**：`PMREMGenerator` 从程序化等距柱状 Canvas 生成环境贴图，`scene.environment` 提供反射与漫反射环境光。
- **灯光**：暖色主光（带 2048² PCF 软阴影）+ 冷色补光 + 橙色轮廓光 + 顶光 + 半球光。
- **舞台**：`ShadowMaterial` 透明阴影承接面 + 细线圆环 + 青色 / 琥珀色发光圆弧 + 径向刻度 + 程序化星空与漂浮尘埃。
- **相机**：自写鼠标跟随 / 拖拽 / 滚轮 / 双指缩放；对长宽比变化做 FOV 与距离适配；通过投影矩阵偏移让模型避开侧栏与标题。
- **拖拽解析**：File API 读取文件，`LoadingManager.setURLModifier` 把外部资源名映射为 Blob URL；FBX / GLTF 使用 `parse` 并显式指定空路径，避免原始文件名干扰；OBJ 自动匹配同名 `.mtl`。
- **UI**：纯 CSS / 原生 JS，无框架；支持响应式、键盘操作与 `prefers-reduced-motion`。
- **资源清理**：替换模型或恢复立方体时，释放旧几何、材质、贴图与 Blob URL，避免重复上传造成内存泄漏。

## 文件结构

```text
.
├─ index.html                 页面入口（主入口）
├─ follow.html                与 index.html 相同，兼容课程脚手架命名
├─ styles.css                 界面、加载页、拖拽浮层、响应式样式
├─ app.js                     Three.js 场景、立方体、上传解析、相机与 UI
├─ start.bat                  直接打开 index.html
├─ preview.png                页面静态预览
├─ README.md
├─ .gitignore
├─ .nojekyll                  让 GitHub Pages 按纯静态文件发布
├─ vendor/
│  └─ three/
│     ├─ three.min.js         Three.js r147
│     ├─ FBXLoader.js
│     ├─ GLTFLoader.js
│     ├─ OBJLoader.js
│     ├─ MTLLoader.js
│     ├─ RoundedBoxGeometry.js
│     ├─ fflate.min.js        FBX 压缩数组解压依赖
│     ├─ LICENSE              Three.js MIT 许可证
│     └─ FFLATE-LICENSE       fflate MIT 许可证
├─ samples/                   用于测试拖拽上传的小型 OBJ / GLTF / GLB 示例
└─ 20261215000304_0b008e10.fbx   旧版源文件（未使用，默认被 .gitignore 忽略）
```

> 旧版的 `assets/model-data.js`、`assets/textures/` 与 `tools/convert_fbx.py` 已移除。当前页面从零构建立方体，不再依赖任何预转换模型资产。原始 `20261215000304_0b008e10.fbx` 和参考 `.webp` 图片仍保留在本地，但被 `.gitignore` 排除，不会进入 Git 仓库。

## 上传到 GitHub 并发布为网页

1. 在 GitHub 新建一个**空仓库**，然后在当前目录执行：

   ```powershell
   git init -b main
   git add .
   git commit -m "Add cube demo with drag-and-drop 3D viewer"
   git remote add origin https://github.com/YOUR_NAME/REPO_NAME.git
   git push -u origin main
   ```

   把 `YOUR_NAME`、`REPO_NAME` 替换成自己的用户名和仓库名。首次推送时 Git Credential Manager 会弹出浏览器登录；如果没有弹出，使用个人访问令牌（PAT）作为密码，或安装 GitHub CLI 后执行 `gh auth login`。

   整个仓库只有几 MB（Three.js 与页面代码），原始 FBX 和旧版大资产已经不在提交范围内。

2. 打开仓库 **Settings → Pages → Build and deployment**：
   - Source 选择 **Deploy from a branch**
   - Branch 选择 **main**，目录选择 **/(root)**
   - 保存并等待 1–2 分钟

3. 访问 `https://YOUR_NAME.github.io/REPO_NAME/`。

也可以直接在 GitHub 网页端使用 **Add file → Upload files** 把本目录文件拖入浏览器完成上传；入口仍以 `index.html` 为准。

## 可调参数

用于调试或分享固定视角：

| 参数 | 示例 | 说明 |
| --- | --- | --- |
| `auto=0` | `?auto=0` | 关闭默认的自动旋转 |
| `yaw` | `?yaw=0.66` | 初始水平方位角（弧度） |
| `pitch` | `?pitch=0.3` | 初始俯仰角（弧度） |
| `dist` | `?dist=13` | 初始相机距离 |
| `dpr` | `?dpr=1.5` | 强制设备像素比（默认按 370 万像素预算限制） |
| `touch=1` | `?touch=1` | 强制使用触屏提示文案 |

## 第三方许可

- [Three.js](https://threejs.org/) r147 — MIT，许可证见 `vendor/three/LICENSE`
- [fflate](https://github.com/101arrowz/fflate) — MIT，许可证见 `vendor/three/FFLATE-LICENSE`
- Three.js 自带的 FBX / glTF / OBJ / MTL 加载器与 RoundedBoxGeometry 随 Three.js 一并以 MIT 许可使用。
