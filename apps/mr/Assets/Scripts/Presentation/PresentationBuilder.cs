using UnityEngine;

public class PresentationBuilder : MonoBehaviour
{
    [SerializeField] private TextElementFactory textElementFactory;
    [SerializeField] private ImageElementFactory imageElementFactory;
    [SerializeField] private ModelElementFactory modelElementFactory;
    [SerializeField] private SlideController slideController;

    private BuiltPresentation currentBuiltPresentation;
    private ManifestResponse currentManifest;

    private void Awake()
    {
        ResolveElementFactories();
    }

    private void Reset()
    {
        ResolveElementFactories();
    }

    public BuiltPresentation BuildFromJson(string json)
    {
        if (string.IsNullOrEmpty(json))
        {
            Debug.LogError("PresentationBuilder: json is null or empty");
            return null;
        }

        currentManifest = JsonUtility.FromJson<ManifestResponse>(json);

        if (currentManifest == null)
        {
            Debug.LogError("PresentationBuilder: failed to parse manifest json");
            return null;
        }

        return BuildFromManifest(currentManifest);
    }

    private BuiltPresentation BuildFromManifest(ManifestResponse manifest)
    {
        ResolveElementFactories();
        ClearCurrentPresentation();

        GameObject presentationRoot = new GameObject($"Presentation_{manifest.presentationId}");

        BuiltPresentation built = new BuiltPresentation
        {
            presentationId = manifest.presentationId,
            title = manifest.title,
            presentationRoot = presentationRoot
        };

        foreach (ManifestSlide slide in manifest.slides)
        {
            GameObject slideRoot = new GameObject($"Slide_{slide.orderIndex}_{slide.id}");
            slideRoot.transform.SetParent(presentationRoot.transform, false);

            BuiltSlide builtSlide = new BuiltSlide
            {
                slideId = slide.id,
                orderIndex = slide.orderIndex,
                slideRoot = slideRoot
            };

            foreach (ManifestElement element in slide.elements)
            {
                GameObject createdObject = CreateElementObject(
                    manifest,
                    slide,
                    element,
                    slideRoot.transform
                );

                if (createdObject == null)
                {
                    continue;
                }

                AddMetaData(createdObject, manifest, slide, element);

                builtSlide.elementIds.Add(element.id);
                builtSlide.objectsByElementId[element.id] = createdObject;
            }

            built.slides.Add(builtSlide);
        }


        currentBuiltPresentation = built;

        if (slideController != null)
        {
            slideController.SetPresentation(built);
        }
        else
        {
            Debug.LogWarning("PresentationBuilder: slideController is not assigned");
        }

        Debug.Log($"Presentation built: {built.title} / slides: {built.slides.Count}");


        return built;
    }

    private GameObject CreateElementObject(
        ManifestResponse manifest,
        ManifestSlide slide,
        ManifestElement element,
        Transform slideParent
    )
    {
        switch (element.type)
        {
            case "text":
                if (textElementFactory == null)
                {
                    Debug.LogError($"PresentationBuilder: textElementFactory is not assigned for element: {element.id}");
                    return null;
                }

                return textElementFactory.Create(element, slideParent);

            case "image":
                if (imageElementFactory == null)
                {
                    Debug.LogError($"PresentationBuilder: imageElementFactory is not assigned for element: {element.id}");
                    return null;
                }

                return imageElementFactory.Create(element, slideParent);

            case "model":
                if (modelElementFactory == null)
                {
                    Debug.LogError($"PresentationBuilder: modelElementFactory is not assigned for element: {element.id}");
                    return null;
                }

                return modelElementFactory.Create(element, slideParent);

            default:
                Debug.LogWarning($"Unknown element type: {element.type}");
                return null;
        }
    }

    private void AddMetaData(
        GameObject obj,
        ManifestResponse manifest,
        ManifestSlide slide,
        ManifestElement element
    )
    {
        PresentationElementObject meta = obj.AddComponent<PresentationElementObject>();

        meta.presentationId = manifest.presentationId;
        meta.slideId = slide.id;
        meta.slideIndex = slide.orderIndex;
        meta.elementId = element.id;
        meta.elementType = element.type;
    }

    private void ClearCurrentPresentation()
    {
        if (currentBuiltPresentation == null)
        {
            return;
        }

        if (currentBuiltPresentation.presentationRoot != null)
        {
            Destroy(currentBuiltPresentation.presentationRoot);
        }

        currentBuiltPresentation = null;
    }

    private void ResolveElementFactories()
    {
        if (textElementFactory == null)
        {
            textElementFactory = GetComponent<TextElementFactory>();
        }

        if (imageElementFactory == null)
        {
            imageElementFactory = GetComponent<ImageElementFactory>();
        }

        if (modelElementFactory == null)
        {
            modelElementFactory = GetComponent<ModelElementFactory>();
        }
    }
}
