using UnityEngine;

public class PresentationBuilder : MonoBehaviour
{
    [SerializeField] private TextElementFactory textElementFactory;
    [SerializeField] private ImageElementFactory imageElementFactory;
    [SerializeField] private ModelElementFactory modelElementFactory;
    [SerializeField] private SlideController slideController;

    private BuiltPresentation currentBuiltPresentation;
    private ManifestResponse currentManifest;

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
                return textElementFactory.Create(element, slideParent);

            case "image":
                Debug.LogWarning($"Image element is not supported yet: {element.id}");
                return null;

            case "model":
                Debug.LogWarning($"Model element is not supported yet: {element.id}");
                return null;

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
}
