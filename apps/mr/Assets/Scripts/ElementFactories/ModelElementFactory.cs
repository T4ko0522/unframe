using UnityEngine;

public class ModelElementFactory : MonoBehaviour
{
    [SerializeField] private GameObject defaultModelPrefab;

    public GameObject Create(ManifestElement element, Transform parent)
    {
        if (element == null)
        {
            Debug.LogError("ModelElementFactory: element is null");
            return null;
        }

        GameObject modelObject;

        if (defaultModelPrefab != null)
        {
            modelObject = Instantiate(defaultModelPrefab, parent);
            modelObject.name = $"Model_{element.id}";
        }
        else
        {
            modelObject = GameObject.CreatePrimitive(PrimitiveType.Cube);
            modelObject.name = $"Model_{element.id}";
            modelObject.transform.SetParent(parent, false);
        }

        TransformApplier.Apply(modelObject, element.transform);

        if (element.asset != null && !string.IsNullOrEmpty(element.asset.url))
        {
            Debug.Log($"ModelElementFactory: model url received: {element.asset.url}");
            Debug.LogWarning("ModelElementFactory: runtime FBX loading is not implemented yet. Using placeholder object.");
        }

        return modelObject;
    }
}