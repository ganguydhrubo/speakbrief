if(NOT TARGET hermes-engine::hermesvm)
add_library(hermes-engine::hermesvm SHARED IMPORTED)
set_target_properties(hermes-engine::hermesvm PROPERTIES
    IMPORTED_LOCATION "C:/Users/Dhrubo/.gradle/caches/9.4.1/transforms/30605e8241fd50bec09def82eb685929/transformed/hermes-android-260318099.0.5-release/prefab/modules/hermesvm/libs/android.x86_64/libhermesvm.so"
    INTERFACE_INCLUDE_DIRECTORIES "C:/Users/Dhrubo/.gradle/caches/9.4.1/transforms/30605e8241fd50bec09def82eb685929/transformed/hermes-android-260318099.0.5-release/prefab/modules/hermesvm/include"
    INTERFACE_LINK_LIBRARIES ""
)
endif()

