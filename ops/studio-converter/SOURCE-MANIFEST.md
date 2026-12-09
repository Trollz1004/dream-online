# Studio converter source manifest

Git clones are pinned and checked out at these commits:

- [https://github.com/VAST-AI-Research/TripoSR.git](https://github.com/VAST-AI-Research/TripoSR.git): `107cefdc244c39106fa830359024f6a2f1c78871`
- [https://github.com/VAST-AI-Research/TripoSG.git](https://github.com/VAST-AI-Research/TripoSG.git): `fc5c40990181e2a756c4e0b1c2f4d6b5202faf8c`

Hugging Face model repositories are pinned in the URLs below. Python and npm dependencies are installed from package indexes without pinned versions or upstream commits; their sizes are not fixed. The GitHub u2net release URL is a release asset, not a commit pin. Published SHA-256 values are metadata, not yet verified by this installer.

| File URL | Bytes | Licence | Published SHA-256 |
| --- | ---: | --- | --- |
| [TripoSR/config.yaml](https://huggingface.co/stabilityai/TripoSR/resolve/5b521936b01fbe1890f6f9baed0254ab6351c04a/config.yaml) | 987 | MIT (model repository) | not published |
| [TripoSR/model.ckpt](https://huggingface.co/stabilityai/TripoSR/resolve/5b521936b01fbe1890f6f9baed0254ab6351c04a/model.ckpt) | 1677246742 | MIT (model repository) | 429e2c6b22a0923967459de24d67f05962b235f79cde6b032aa7ed2ffcd970ee |
| [u2net/u2net.onnx](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net.onnx) | 175997641 | Apache-2.0 (U2-Net) | not published |
| [TripoSG/model_index.json](https://huggingface.co/VAST-AI/TripoSG/resolve/2c1c516d22d58db486a058d98d31bb6177344e06/model_index.json) | 525 | MIT (model repository) | not published |
| [TripoSG/feature_extractor_dinov2/preprocessor_config.json](https://huggingface.co/VAST-AI/TripoSG/resolve/2c1c516d22d58db486a058d98d31bb6177344e06/feature_extractor_dinov2/preprocessor_config.json) | 436 | MIT (model repository) | not published |
| [TripoSG/image_encoder_dinov2/config.json](https://huggingface.co/VAST-AI/TripoSG/resolve/2c1c516d22d58db486a058d98d31bb6177344e06/image_encoder_dinov2/config.json) | 1104 | MIT (model repository) | not published |
| [TripoSG/image_encoder_dinov2/model.safetensors](https://huggingface.co/VAST-AI/TripoSG/resolve/2c1c516d22d58db486a058d98d31bb6177344e06/image_encoder_dinov2/model.safetensors) | 1217522888 | MIT (model repository) | 399fba97a95f22c36834418bc69373364a99af3a1153da1c0fb31db567c92e23 |
| [TripoSG/scheduler/scheduler_config.json](https://huggingface.co/VAST-AI/TripoSG/resolve/2c1c516d22d58db486a058d98d31bb6177344e06/scheduler/scheduler_config.json) | 158 | MIT (model repository) | not published |
| [TripoSG/transformer/config.json](https://huggingface.co/VAST-AI/TripoSG/resolve/2c1c516d22d58db486a058d98d31bb6177344e06/transformer/config.json) | 191 | MIT (model repository) | not published |
| [TripoSG/transformer/diffusion_pytorch_model.safetensors](https://huggingface.co/VAST-AI/TripoSG/resolve/2c1c516d22d58db486a058d98d31bb6177344e06/transformer/diffusion_pytorch_model.safetensors) | 5758280104 | MIT (model repository) | 9192b5923f7b605b394192809aa2ceb73bf0f4009674d8e3b999b45bb97d4bf2 |
| [TripoSG/vae/config.json](https://huggingface.co/VAST-AI/TripoSG/resolve/2c1c516d22d58db486a058d98d31bb6177344e06/vae/config.json) | 335 | MIT (model repository) | not published |
| [TripoSG/vae/diffusion_pytorch_model.safetensors](https://huggingface.co/VAST-AI/TripoSG/resolve/2c1c516d22d58db486a058d98d31bb6177344e06/vae/diffusion_pytorch_model.safetensors) | 970685468 | MIT (model repository) | a2e667c24927a5a35e5f19fcb4c75890e9399aa966b6db8131d7df733a750c8b |

Hugging Face metadata: [TripoSR](https://huggingface.co/api/models/stabilityai/TripoSR?blobs=true), [TripoSG](https://huggingface.co/api/models/VAST-AI/TripoSG?blobs=true). [u2net release](https://github.com/danielgatis/rembg/releases/tag/v0.0.0).

TripoSG root [LICENSE](https://github.com/VAST-AI-Research/TripoSG/blob/main/LICENSE) is MIT, while `triposg/models/attention_processor.py` and `triposg/models/transformers/triposg_transformer.py` carry the Tencent Hunyuan Community License Agreement. Its [NOTICE](https://github.com/VAST-AI-Research/TripoSG/blob/main/NOTICE) and README credit HunyuanDiT and FlashVDM. TripoSG is experimental and never ships.

The non-commercial Bria background model remains blocked; rembg uses u2net.
