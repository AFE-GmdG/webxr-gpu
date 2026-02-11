import RendererApi from "../renderer/api";

type InitializeOptions = {
  rendererApi: RendererApi;

  onUserStart: () => void;
  onUserStop?: () => void;
};

export default InitializeOptions;
