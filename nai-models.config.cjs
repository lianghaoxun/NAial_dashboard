// NAI 绘图工作台的模型能力配置
// 只改这个文件即可增删模型 / 调整参数，改完重启 node nai-studio.cjs 生效。
// 前端通过 GET /models 自动读取，不需要改 NAI本地绘图.html。
//
// 以下能力已于 2026-12-02 对上游实测（约 37 张图，见项目配置内部报告）：
//   步数 1~28 可用；29~50 上游接受但会因点数不足返回 402，故上限锁 28。
//   尺寸规则：宽高均为 64 的倍数，各边 64~2048，总像素不超过 1048576；超出 1MP 会 402。
//   采样器只列实测可用的 6 个；plms/ddim/k_dpm_2*/k_lms/k_dpmpp_3m_sde/ddim_v3 上游报错，
//   nai_smea / nai_smea_dyn 会静默回退成 k_euler_ancestral，均不开放。
//   seed 上游接受但两次同种子出图不同，不可复现，故不再提供。
//   参考图（图生图）在 V5 上实测可用。
//
// 2026-12-03 以本地网关 127.0.0.1:8000 复测（用户确认以此为准）：
//   V5 Full / V5 Curated 带参考图正常出图；V4.5 Full 带图一律 400，故关闭其参考图。
//   nai-diffusion-5-full-inpainting 被网关识别但任何参数组合都 400（其它 -inpainting 名字为 503 未知模型），
//   即该网关无法做局部重绘，故已从列表移除。
//
// V4.5 按上游文档补充（文档更新于 2026-09-15）：步数 1~50、尺寸规则与 V5 相同，
// 但 V4/V4.5 只支持英文/日文提示词（中文会被清洗或返回 400）。
// 文档称 V4.5 多支持 k_dpm_2_ancestral，但 2026-12-02 实测上游返回 422
//「当前 NovelAI 模型不支持这个采样器」，故不开放，采样器与 V5 相同。
//
// 每个模型的字段：
//   id        上游模型名（提交给 /v1/images/generations 的 model）
//   label     前端下拉框显示名称
//   sizes     前端尺寸预设；实际校验按 sizeRule（预设本身都符合规则）
//   sizeRule  自定义尺寸规则：{min, max, multiple, maxPixels}
//   reference 是否允许上传参考图（图生图）
//   mask      是否为局部重绘模型（必须同时上传原图与蒙版）
//   steps     步数范围 {min, max, default}
//   samplers  可用采样器；第一项为默认
//   negative  是否支持负面提示词
//   note      模型提示文案（可选，前端显示在模型说明处）
//
// 未写的字段使用下面的 defaults。第一个模型同时作为默认模型。

const defaults = {
  sizes: ['1024x1024', '832x1216', '1216x832', '768x1344', '1344x768', '896x1152', '1152x896', '1536x640', '640x1536', '2048x512', '512x2048', '512x512'],
  sizeRule: {min: 64, max: 2048, multiple: 64, maxPixels: 1048576},
  reference: true,
  mask: false,
  negative: true,
  steps: {min: 1, max: 28, default: 28},
  samplers: ['k_euler_ancestral', 'k_euler', 'k_dpmpp_2m', 'k_dpmpp_2s_ancestral', 'k_dpmpp_sde', 'k_dpmpp_2m_sde'],
};

const list = [
  {
    id: 'nai-diffusion-5-full',
    label: 'V5 Full',
  },
  {
    id: 'nai-diffusion-5-curated',
    label: 'V5 Curated',
  },
  {
    id: 'nai-diffusion-4-5-full',
    label: 'V4.5 Full',
    // 2026-12-03 对 127.0.0.1:8000 网关实测：带 image 的请求（仅 image、image+strength）均返回 400
    //「检查完整模型名、非空 prompt 和本页示例参数」，即该网关不接受 V4.5 的图生图，故关闭参考图。
    reference: false,
    note: 'V4.5 仅支持英文/日文提示词（中文会被清洗或报错），且不支持参考图（图生图请用 V5）。',
  },
];

const models = Object.fromEntries(list.map(({ id, ...caps }) => [id, { ...defaults, ...caps }]));

module.exports = { defaultModel: list[0].id, models };