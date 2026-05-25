using UnityEngine;
using UnityEngine.InputSystem;

public class SlideInputTester : MonoBehaviour
{
    [SerializeField] private SlideController slideController;

    void Update()
    {
        if (slideController == null)
        {
            return;
        }

        if (Keyboard.current == null)
        {
            return;
        }

        if (Keyboard.current.rightArrowKey.wasPressedThisFrame)
        {
            slideController.NextSlide();
        }

        if (Keyboard.current.leftArrowKey.wasPressedThisFrame)
        {
            slideController.PreviousSlide();
        }
    }
}
