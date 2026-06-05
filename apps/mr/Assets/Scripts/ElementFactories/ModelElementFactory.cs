using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using UnityEngine;
using UnityEngine.Networking;

#if UNITY_EDITOR
using UnityEditor;
#endif

public class ModelElementFactory : MonoBehaviour
{
    [SerializeField] private GameObject localTestModelPrefab;
    [SerializeField] private int modelRequestTimeoutSeconds = 30;
    [SerializeField] private string editorFbxCacheDirectory = "Assets/Generated/RemoteModels";
    [SerializeField] private Color fallbackModelMaterialColor = Color.white;

    private static readonly Regex ReferencedTextureRegex = new Regex(
        @"[A-Za-z0-9_\-./\\% ]+\.(?:png|jpg|jpeg|tga)",
        RegexOptions.IgnoreCase | RegexOptions.Compiled
    );

    public GameObject Create(ManifestElement element, Transform parent)
    {
        if (element == null)
        {
            Debug.LogError("ModelElementFactory: element is null");
            return null;
        }

        ManifestAsset asset = ResolveModelAsset(element);
        bool hasRemoteModel = asset != null && !string.IsNullOrEmpty(asset.url);

        GameObject modelObject = !hasRemoteModel && localTestModelPrefab != null
            ? Instantiate(localTestModelPrefab, parent)
            : new GameObject();

        modelObject.name = $"Model_{element.id}";

        if (hasRemoteModel || localTestModelPrefab == null)
        {
            modelObject.transform.SetParent(parent, false);
        }

        TransformApplier.ApplyModelContainer(modelObject, element.transform);

        if (hasRemoteModel)
        {
            RemoteModelAsset remoteAsset = modelObject.GetComponent<RemoteModelAsset>();
            if (remoteAsset == null)
            {
                remoteAsset = modelObject.AddComponent<RemoteModelAsset>();
            }

            remoteAsset.MarkPending(asset);

            if (!IsSupportedFbxAsset(asset))
            {
                remoteAsset.MarkUnsupported(
                    $"Unsupported remote model asset. filename={asset.filename}, mimeType={asset.mimeType}"
                );
                Debug.LogWarning($"ModelElementFactory: unsupported remote model asset: {asset.url}");
                return modelObject;
            }

            if (Application.isPlaying)
            {
                remoteAsset.MarkDownloading();
                StartCoroutine(LoadRemoteFbx(element, asset, modelObject, remoteAsset));
            }
        }

        return modelObject;
    }

    public static bool IsSupportedFbxAsset(ManifestAsset asset)
    {
        if (asset == null)
        {
            return false;
        }

        return HasFbxExtension(asset.filename) || HasFbxExtension(asset.url);
    }

    public static string ResolveEditorFbxCacheAssetPath(ManifestAsset asset, string cacheDirectory)
    {
        string directory = string.IsNullOrEmpty(cacheDirectory)
            ? "Assets/Generated/RemoteModels"
            : cacheDirectory.TrimEnd('/');

        string key = !string.IsNullOrEmpty(asset?.assetId)
            ? asset.assetId
            : HashForPath(asset?.url ?? asset?.filename ?? "remote-model");

        return $"{directory}/{SanitizeFileToken(key)}.fbx";
    }

    public static ManifestAsset ResolveModelAsset(ManifestElement element)
    {
        if (element == null)
        {
            return null;
        }

        if (element.asset != null && !string.IsNullOrEmpty(element.asset.url))
        {
            return element.asset;
        }

        if (string.IsNullOrEmpty(element.src))
        {
            return element.asset;
        }

        return new ManifestAsset
        {
            assetId = element.assetId,
            url = element.src,
            filename = element.displayName,
            mimeType = ResolveMimeType(element.displayName, element.src),
            sizeBytes = 0
        };
    }

    private IEnumerator LoadRemoteFbx(
        ManifestElement element,
        ManifestAsset asset,
        GameObject target,
        RemoteModelAsset remoteAsset
    )
    {
#if UNITY_EDITOR
        string assetPath = ResolveEditorFbxCacheAssetPath(asset, editorFbxCacheDirectory);
        string fullPath = Path.GetFullPath(assetPath);
        string directoryPath = Path.GetDirectoryName(fullPath);
        if (!string.IsNullOrEmpty(directoryPath))
        {
            Directory.CreateDirectory(directoryPath);
        }

        remoteAsset.MarkDownloading();

        using UnityWebRequest request = UnityWebRequest.Get(asset.url);
        request.downloadHandler = new DownloadHandlerFile(fullPath);
        request.timeout = modelRequestTimeoutSeconds;

        yield return request.SendWebRequest();

        if (request.result != UnityWebRequest.Result.Success)
        {
            string error = $"{request.responseCode} / {request.error}";
            remoteAsset.MarkFailed(error);
            Debug.LogError($"ModelElementFactory: failed to download FBX: {asset.url}");
            Debug.LogError(error);
            yield break;
        }

        yield return DownloadReferencedTextures(asset.url, assetPath, fullPath);
        ImportFbxAsset(assetPath);

        GameObject importedModel = AssetDatabase.LoadAssetAtPath<GameObject>(assetPath);
        if (importedModel == null)
        {
            string error = $"Downloaded FBX could not be imported: {assetPath}";
            remoteAsset.MarkFailed(error);
            Debug.LogError($"ModelElementFactory: {error}");
            yield break;
        }

        if (target == null)
        {
            yield break;
        }

        GameObject loadedObject = Instantiate(importedModel, target.transform);
        loadedObject.name = $"LoadedFbx_{element.id}";
        loadedObject.transform.localPosition = Vector3.zero;
        loadedObject.transform.localRotation = Quaternion.identity;
        loadedObject.transform.localScale = Vector3.one;
        EnsureRenderableMaterials(loadedObject);

        remoteAsset.MarkLoaded(assetPath);
#else
        remoteAsset.MarkUnsupported(
            "Raw FBX runtime loading is not supported by Unity without a runtime importer. " +
            "Use the editor import path or convert generated models to a runtime-loadable format."
        );
        yield break;
#endif
    }

    private void EnsureRenderableMaterials(GameObject root)
    {
        Renderer[] renderers = root.GetComponentsInChildren<Renderer>(true);
        foreach (Renderer renderer in renderers)
        {
            Material[] materials = renderer.sharedMaterials;
            if (materials == null || materials.Length == 0)
            {
                renderer.sharedMaterial = CreateFallbackModelMaterial();
                continue;
            }

            bool changed = false;
            for (int i = 0; i < materials.Length; i++)
            {
                if (!NeedsFallbackMaterial(materials[i]))
                {
                    continue;
                }

                materials[i] = CreateFallbackModelMaterial();
                changed = true;
            }

            if (changed)
            {
                renderer.sharedMaterials = materials;
            }
        }
    }

    private bool NeedsFallbackMaterial(Material material)
    {
        if (material == null)
        {
            return true;
        }

        if (HasTexture(material))
        {
            return false;
        }

        Color color = ResolveMaterialColor(material);
        return IsDefaultGray(color) || material.name.Contains("Default-Material");
    }

    private Material CreateFallbackModelMaterial()
    {
        Shader shader = Shader.Find("Universal Render Pipeline/Lit");
        if (shader == null)
        {
            shader = Shader.Find("Standard");
        }

        if (shader == null)
        {
            shader = Shader.Find("Sprites/Default");
        }

        Material material = new Material(shader);

        ApplyMaterialColor(material, fallbackModelMaterialColor);
        return material;
    }

#if UNITY_EDITOR
    private IEnumerator DownloadReferencedTextures(string modelUrl, string modelAssetPath, string modelFullPath)
    {
        HashSet<string> textureReferences = FindReferencedTexturePaths(modelFullPath);
        if (textureReferences.Count == 0)
        {
            yield break;
        }

        string fullDirectory = Path.GetDirectoryName(modelFullPath);
        string assetDirectory = Path.GetDirectoryName(modelAssetPath)?.Replace("\\", "/");
        if (string.IsNullOrEmpty(fullDirectory) || string.IsNullOrEmpty(assetDirectory))
        {
            yield break;
        }

        foreach (string textureReference in textureReferences)
        {
            string fileName = Path.GetFileName(textureReference.Replace("\\", "/"));
            if (string.IsNullOrEmpty(fileName))
            {
                continue;
            }

            string textureAssetPath = $"{assetDirectory}/{fileName}";
            string textureFullPath = Path.Combine(fullDirectory, fileName);
            if (File.Exists(textureFullPath))
            {
                AssetDatabase.ImportAsset(textureAssetPath, ImportAssetOptions.ForceUpdate);
                continue;
            }

            string textureUrl = ResolveRelativeAssetUrl(modelUrl, textureReference);
            using UnityWebRequest request = UnityWebRequest.Get(textureUrl);
            request.downloadHandler = new DownloadHandlerFile(textureFullPath);
            request.timeout = modelRequestTimeoutSeconds;

            yield return request.SendWebRequest();

            if (request.result != UnityWebRequest.Result.Success)
            {
                if (File.Exists(textureFullPath))
                {
                    File.Delete(textureFullPath);
                }

                Debug.LogWarning(
                    $"ModelElementFactory: failed to download referenced texture: {textureUrl} / {request.responseCode} / {request.error}"
                );
                continue;
            }

            AssetDatabase.ImportAsset(textureAssetPath, ImportAssetOptions.ForceUpdate);
        }
    }

    private static void ImportFbxAsset(string assetPath)
    {
        AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate);

        ModelImporter importer = AssetImporter.GetAtPath(assetPath) as ModelImporter;
        if (importer == null)
        {
            return;
        }

        importer.materialImportMode = ModelImporterMaterialImportMode.ImportStandard;
        importer.materialSearch = ModelImporterMaterialSearch.Everywhere;
        importer.materialLocation = ModelImporterMaterialLocation.InPrefab;
        importer.SaveAndReimport();
    }

    private static HashSet<string> FindReferencedTexturePaths(string modelFullPath)
    {
        HashSet<string> texturePaths = new HashSet<string>();
        if (!File.Exists(modelFullPath))
        {
            return texturePaths;
        }

        string text = Encoding.UTF8.GetString(File.ReadAllBytes(modelFullPath));
        MatchCollection matches = ReferencedTextureRegex.Matches(text);
        foreach (Match match in matches)
        {
            string value = match.Value.Trim();
            string fileName = Path.GetFileName(value.Replace("\\", "/"));
            if (string.IsNullOrEmpty(fileName))
            {
                continue;
            }

            texturePaths.Add(value);
        }

        return texturePaths;
    }

    private static string ResolveRelativeAssetUrl(string modelUrl, string relativePath)
    {
        if (!System.Uri.TryCreate(modelUrl, System.UriKind.Absolute, out System.Uri baseUri))
        {
            return relativePath;
        }

        string normalizedPath = relativePath.Replace("\\", "/");
        return new System.Uri(baseUri, normalizedPath).AbsoluteUri;
    }
#endif

    private static bool HasFbxExtension(string value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return false;
        }

        string path = value.Split('?')[0];
        return path.EndsWith(".fbx", System.StringComparison.OrdinalIgnoreCase);
    }

    private static string ResolveMimeType(string filename, string url)
    {
        if (HasFbxExtension(filename) || HasFbxExtension(url))
        {
            return "application/octet-stream";
        }

        return null;
    }

    private static void ApplyModelContainerTransform(GameObject obj, ManifestTransform transform)
    {
        if (obj == null || transform == null)
        {
            return;
        }

        ManifestVector3 position = transform.position;
        if (position != null)
        {
            obj.transform.localPosition = new Vector3(position.x, position.y, position.z);
        }

        ManifestVector3 rotation = transform.rotation;
        if (rotation != null)
        {
            obj.transform.localEulerAngles = new Vector3(rotation.x, rotation.y, rotation.z);
        }

        float uniformScale = ResolveUniformModelScale(transform.scale);
        obj.transform.localScale = new Vector3(uniformScale, uniformScale, uniformScale);
    }

    private static float ResolveUniformModelScale(ManifestVector3 scale)
    {
        if (scale == null)
        {
            return 1f;
        }

        float x = Mathf.Abs(scale.x);
        float y = Mathf.Abs(scale.y);
        float z = Mathf.Abs(scale.z);
        if (x <= 0f && y <= 0f && z <= 0f)
        {
            return 1f;
        }

        float rawScale;
        if (z > 0f && !Mathf.Approximately(z, 1f))
        {
            rawScale = Mathf.Max(x, y, z);
            return rawScale;
        }

        if (x > 0f || y > 0f)
        {
            rawScale = Mathf.Max(x, y);
            return rawScale;
        }

        rawScale = z > 0f ? z : 1f;
        return rawScale;
    }

    private static bool HasTexture(Material material)
    {
        return HasTexture(material, "_BaseMap") || HasTexture(material, "_MainTex");
    }

    private static bool HasTexture(Material material, string propertyName)
    {
        return material.HasProperty(propertyName) && material.GetTexture(propertyName) != null;
    }

    private static Color ResolveMaterialColor(Material material)
    {
        if (material.HasProperty("_BaseColor"))
        {
            return material.GetColor("_BaseColor");
        }

        if (material.HasProperty("_Color"))
        {
            return material.GetColor("_Color");
        }

        return Color.gray;
    }

    private static bool IsDefaultGray(Color color)
    {
        return Mathf.Abs(color.r - color.g) < 0.03f
            && Mathf.Abs(color.g - color.b) < 0.03f
            && color.r > 0.35f
            && color.r < 0.65f;
    }

    private static void ApplyMaterialColor(Material material, Color color)
    {
        if (material.HasProperty("_BaseColor"))
        {
            material.SetColor("_BaseColor", color);
        }

        if (material.HasProperty("_Color"))
        {
            material.SetColor("_Color", color);
        }
    }

    private static string SanitizeFileToken(string value)
    {
        char[] chars = value.ToCharArray();
        for (int i = 0; i < chars.Length; i++)
        {
            if (!char.IsLetterOrDigit(chars[i]) && chars[i] != '-' && chars[i] != '_')
            {
                chars[i] = '_';
            }
        }

        return new string(chars);
    }

    private static string HashForPath(string value)
    {
        unchecked
        {
            uint hash = 2166136261;
            for (int i = 0; i < value.Length; i++)
            {
                hash ^= value[i];
                hash *= 16777619;
            }

            return hash.ToString("x8");
        }
    }
}
